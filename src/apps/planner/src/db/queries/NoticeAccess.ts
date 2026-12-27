import { and, eq, inArray } from 'drizzle-orm';
import type { InboxEntry, NoticeKind } from '../../contracts';
import { permitsType, canSendForPosition } from '../../permissions';
import { remainingDuty } from '../../Volunteers';
import {
  plannerPlanTable as plan,
  plannerPositionTable as position,
  plannerPublicationTable as publication,
} from '../index';
import { planFilter } from './Access';
import { opportunities } from './Coverage';
import { mailingDates } from './Mailing';
import { staffingAccess } from './Ministries';
import type { Account, Audience, Notice } from './Notices';
import { declineAuthor, leads, manages, member, scheduledVolunteer } from './Notices';
import { scheduleStarts, warningsChanged } from './ReadSchedule';
import type { ChurchScope } from './Volunteers';
import { assignee, locksSchedule } from './Volunteers';

type Slots = Awaited<ReturnType<typeof noticeSlots>>;
type Slot = NonNullable<ReturnType<Slots['get']>>;
type Reference = NonNullable<Notice['scope']['positions']>[number];
type PermittedNotice = {
  content: Notice['content'];
  positions?: Reference[];
  superseded?: Reference[];
};

async function noticeSlots(
  scope: ChurchScope,
  options: { ids: string[]; now: number; person: Account },
) {
  const { ids, now } = options;
  if (!ids.length) {
    return new Map<string, never>();
  }
  const rows = await scope.db
    .select({
      row: position,
      date: plan.date,
      serviceTypeId: plan.serviceTypeId,
      cancelled: plan.cancelled,
      cancellationVersion: plan.cancellationVersion,
      times: plan.times,
      teamCalls: plan.teamCalls,
      starts: scheduleStarts,
      published: publication.version,
    })
    .from(position)
    .innerJoin(plan, and(eq(position.churchId, plan.churchId), eq(position.planId, plan.id)))
    .leftJoin(
      publication,
      and(
        eq(publication.churchId, plan.churchId),
        eq(publication.id, plan.id),
        eq(publication.archived, false),
        planFilter(publication, options.person.rights),
      ),
    )
    .where(
      and(
        eq(position.churchId, scope.churchId),
        eq(plan.archived, false),
        inArray(position.id, ids),
      ),
    );
  return new Map(
    rows.map((slot) => {
      const { times } = remainingDuty({ ...slot, ...slot.row, now });
      return [slot.row.id, { ...slot, times }];
    }),
  );
}

type SlotOptions = {
  data: Audience;
  person: Account;
  actor?: Account;
  item: Notice;
  ref: Reference;
  slots: Slots;
  now: number;
};

function matchesClock(options: SlotOptions, slot: Slot) {
  const { row, cancelled, times } = slot;
  const { item, ref, now } = options;
  const { slotId, start } = item.scope;
  return (
    (!ref.status || row.status === ref.status) &&
    cancelled === (item.content.kind === 'cancellation') &&
    (!cancelled || item.scope.cancellationVersion === slot.cancellationVersion) &&
    times.length > 0 &&
    (!slotId ||
      (times.some((time) => time.id === slotId) &&
        slot.starts[slotId] === start &&
        start !== undefined &&
        start > now))
  );
}

function isPlanNotice(kind: NoticeKind) {
  return kind === 'publication' || kind === 'cancellation';
}

function validRecipient(
  options: Pick<SlotOptions, 'person' | 'actor' | 'item'> & {
    row: typeof position.$inferSelect;
    access: ReturnType<typeof staffingAccess>;
    owner?: Account;
    published: number | null;
    publicationVersion?: number;
  },
) {
  const { person, actor, item, row, access, owner, published, publicationVersion } = options;
  const { kind } = item.content;
  if (actor && !canSendForPosition(actor.rights, access.led)) {
    return false;
  }
  if (kind === 'message') {
    return owner === person && access.eligible(person.userId) && Boolean(row.requestId);
  }
  if (!locksSchedule(row) || scheduledVolunteer(options) !== person) {
    return false;
  }
  if (isPlanNotice(kind)) {
    return publicationVersion === undefined || publicationVersion === published;
  }
  return (
    kind === 'rescheduled' || kind === 'service' || kind === 'rehearsal' || row.status === 'pending'
  );
}

function coverageNotice(options: SlotOptions, row: typeof position.$inferSelect) {
  const { person, item, data } = options;
  const { kind } = item.content;
  const owner = assignee(row, data.accounts);
  if (kind === 'substitute' || kind === 'signup') {
    // The batched offer lookup below checks membership, availability and the live offer ID.
    return Boolean(item.scope.offerId);
  }
  if (kind === 'covered' || kind === 'passed') {
    return Boolean(
      owner &&
      row.status === 'accepted' &&
      (kind === 'covered' ? owner !== person : owner === person && !row.substitute),
    );
  }
  return null;
}

function validAssignment(options: SlotOptions, slot: Slot) {
  const { data, person, actor, item } = options;
  const { row, serviceTypeId } = slot;
  const { kind } = item.content;
  const { publicationVersion } = item.scope;
  const owner = assignee(row, data.accounts);
  const access = staffingAccess({
    teams: data.teams,
    target: row,
    userId: actor?.userId ?? '',
    serviceTypeId,
  });
  // Only automatic slot notices depend on the team's current service link.
  if (item.scope.slotId && access.unlinked) {
    return false;
  }
  const coverage = coverageNotice(options, row);
  if (coverage !== null) {
    return coverage;
  }
  if (kind === 'accepted' || kind === 'declined' || kind === 'replaced') {
    return Boolean(
      owner &&
      row.status === (kind === 'replaced' ? 'accepted' : kind) &&
      leads(data, row, serviceTypeId, person),
    );
  }
  if (kind === 'unfilled' || kind === 'unconfirmed') {
    const filled = scheduledVolunteer({ row, owner, access });
    return (
      leads(data, row, serviceTypeId, person) &&
      (kind === 'unfilled' ? !filled : filled && row.status !== 'accepted')
    );
  }
  return validRecipient({
    person,
    actor,
    item,
    row,
    access,
    owner,
    published: slot.published,
    publicationVersion,
  });
}

function validSlot(options: SlotOptions) {
  const { data, person, actor, item, ref, slots } = options;
  const slot = slots.get(ref.id);
  if (
    !slot ||
    !permitsType(person.rights, slot.serviceTypeId) ||
    (actor && !permitsType(actor.rights, slot.serviceTypeId)) ||
    (item.content.kind === 'publication' && slot.published === null) ||
    !matchesClock(options, slot)
  ) {
    return false;
  }
  const { row, serviceTypeId } = slot;
  const { kind } = item.content;
  // An automatic refill replaces the request, but the original reply survives subsequent replies.
  if (kind === 'declined' && actor) {
    return Boolean(
      row.declinedUsers?.includes(actor.userId) && leads(data, row, serviceTypeId, person),
    );
  }
  return row.requestId === ref.requestId && validAssignment(options, slot);
}

function currentRule(options: Pick<SlotOptions, 'data' | 'item' | 'actor'>) {
  const { data, item, actor } = options;
  const { ruleVersion, declineVersion, teamId } = item.scope;
  if (ruleVersion === undefined) {
    return declineVersion === undefined;
  }
  const rule = data.rules.get(teamId ?? '');
  if (!rule) {
    return false;
  }
  const { kind } = item.content;
  if (kind === 'signup' || kind === 'request') {
    const policy = rule.declinePolicy;
    const author = declineAuthor(data, rule);
    if (!author || policy?.mode !== (kind === 'signup' ? 'notify' : 'refill')) {
      return false;
    }
    // Older signups omitted the author. Trust legacy notices only under the original rule.
    if (declineVersion === undefined) {
      return rule.version === ruleVersion && (actor === author || (kind === 'signup' && !actor));
    }
    return actor === author && declineVersion === (policy.version ?? 0);
  }
  const author = assignee(rule, data.accounts);
  return Boolean(rule.version === ruleVersion && author && manages(data, rule.teamId, author));
}

function usesRemainingDates(kind: NoticeKind, positionCount: number) {
  return (
    isPlanNotice(kind) ||
    kind === 'request' ||
    kind === 'message' ||
    (kind === 'reminder' && positionCount === 1)
  );
}

function permittedNotice(options: {
  data: Audience;
  person: Account;
  item: Notice;
  slots: Slots;
  now: number;
}): PermittedNotice | null {
  const { data, person, item } = options;
  const { content } = item;
  const { teamId, positions } = item.scope;
  const actor = item.scope.actor && assignee(item.scope.actor, data.accounts);
  if (
    item.membership !== person.membership ||
    item.userId !== person.userId ||
    (item.scope.actor && !actor) ||
    !currentRule({ data, item, actor })
  ) {
    return null;
  }
  if (positions?.length) {
    const valid = (ref: Reference) => validSlot({ ...options, ref, actor });
    if (!usesRemainingDates(content.kind, positions.length)) {
      if (!positions.every(valid)) {
        return null;
      }
      if (!content.duties) {
        return { content, positions };
      }
      // Keep the reviewed clocks, but omit duties that ended while the notice was queued.
      const remaining = new Set(
        positions.flatMap((ref) => options.slots.get(ref.id)?.times.map((slot) => slot.id) ?? []),
      );
      const duties = content.duties.filter((duty) => remaining.has(duty.id));
      return duties.length ? { content: { ...content, duties }, positions } : null;
    }
    const { current, superseded } = Object.groupBy(positions, (ref) =>
      valid(ref) ? 'current' : 'superseded',
    );
    if (!current) {
      return null;
    }
    const duties = current.flatMap((ref) => {
      const slot = options.slots.get(ref.id);
      return slot ? [{ row: slot, times: slot.times }] : [];
    });
    return {
      positions: current,
      superseded: content.kind === 'request' ? superseded : undefined,
      content: { ...content, dates: mailingDates(duties) },
    };
  }
  if (!actor || !teamId || !member(data, teamId, person.userId)) {
    return null;
  }
  const allowed =
    content.kind === 'chat' ? member(data, teamId, actor.userId) : manages(data, teamId, actor);
  return allowed ? { content } : null;
}

export async function visibleNotices(
  scope: ChurchScope,
  options: {
    data: Audience;
    person: Account;
    items: Notice[];
    now: number;
    dispatch?: boolean;
  },
) {
  const { data, items, dispatch } = options;
  const ids = items.flatMap((item) => item.scope.positions?.map((row) => row.id) ?? []);
  const slots = await noticeSlots(scope, { ids, now: options.now, person: options.person });
  const offers = items.filter((item) => item.scope.offerId);
  const current = offers.length
    ? await opportunities(scope, {
        actor: options.person,
        ids: offers.flatMap((item) => item.scope.positions?.map((row) => row.id) ?? []),
        now: options.now,
      })
    : [];
  const visible: { entry: InboxEntry; superseded?: Reference[] }[] = [];
  for (const item of items) {
    const offer = item.scope.offerId && current.find((row) => row.offerId === item.scope.offerId);
    if (item.scope.offerId && (!offer || offer.blocked)) {
      continue;
    }
    const permitted = permittedNotice({ ...options, item, slots });
    if (!permitted) {
      continue;
    }
    const { content, positions, superseded } = permitted;
    const { actor, teamId } = item.scope;
    const first = positions?.[0];
    const planId = first && slots.get(first.id)?.row.planId;
    if (
      dispatch &&
      actor &&
      positions &&
      (item.content.kind === 'request' || item.content.kind === 'reminder')
    ) {
      const byPlan = Map.groupBy(positions, (ref) => slots.get(ref.id)?.row.planId);
      for (const [id, refs] of byPlan) {
        const reviewed = refs.flatMap((ref) =>
          ref.reviewed ? [{ id: ref.id, ...ref.reviewed }] : [],
        );
        if (
          id &&
          // oxlint-disable-next-line no-await-in-loop -- Stop before reading other plans once a warning has changed.
          (await warningsChanged(
            { ...scope, userId: actor.userId, planId: id, accounts: data.accounts },
            reviewed,
          ))
        ) {
          return [];
        }
      }
    }
    const entry = {
      ...content,
      // A replacement can take only starts that have not yet begun.
      ...(offer && { dates: mailingDates([{ row: offer, times: offer.times }]) }),
      id: item.id,
      createdAt: item.createdAt.toISOString(),
      teamId,
      planId,
    };
    visible.push({ entry, superseded });
  }
  return visible;
}

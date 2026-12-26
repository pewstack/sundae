import { and, eq } from 'drizzle-orm';
import type { PlannerResult, PlanTime, VolunteerChange } from '../../contracts';
import { permitsType } from '../../permissions';
import { dutyScopeError, remainingDuty } from '../../Volunteers';
import type { plannerPlanTable as plan } from '../index';
import {
  plannerCommunicationRuleTable as rules,
  plannerDeliveryTable as delivery,
  plannerPositionTable as position,
} from '../index';
import {
  availableReplacements,
  coverageDuty,
  coverageServices,
  opportunities,
  substituteChoices,
} from './Coverage';
import { mailingDates } from './Mailing';
import { staffingAccess } from './Ministries';
import type { Account, Audience } from './Notices';
import { audience, declineAuthor, enqueue, identity } from './Notices';
import type { Opening } from './RankVolunteers';
import { opening, ranking } from './RankVolunteers';
import { notifyReply } from './ScheduleNotices';
import type { ChurchScope, PositionRow } from './Volunteers';
import { assignee, lockVolunteers } from './Volunteers';

type Draft = typeof plan.$inferSelect & { starts: Record<string, number> };
type Context = {
  draft: Draft;
  row: PositionRow;
  positions: PositionRow[];
  data: Audience;
  actor: Account;
  locale: string;
};

async function update(scope: ChurchScope, row: PositionRow, values: Partial<PositionRow>) {
  const [saved] = await scope.db
    .update(position)
    .set(values)
    .where(and(eq(position.churchId, scope.churchId), eq(position.id, row.id)))
    .returning();
  if (!saved) {
    throw new Error('Locked position disappeared');
  }
  return saved;
}

function declineScope(rule: typeof rules.$inferSelect, author: Account) {
  return {
    teamId: rule.teamId,
    ruleVersion: rule.version,
    declineVersion: rule.declinePolicy?.version ?? 0,
    actor: identity(author),
  };
}

// An explicit team policy can invite one warning-free volunteer. The ordinary
// request outbox rechecks the rule, membership and warnings before delivery.
async function refill(
  scope: ChurchScope,
  options: Context & {
    author: Account;
    rule: typeof rules.$inferSelect;
    slot: Opening;
    now: number;
  },
) {
  const { data, draft, row, author, rule, slot, now } = options;
  if (!slot.people.length || row.status !== 'declined') {
    return false;
  }
  const { rank } = await ranking(scope, { data, openings: [slot], now, rights: author.rights });
  const first = rank(slot).candidates.find((candidate) => !candidate.preferences?.length);
  const person = first && data.accounts.get(first.userId);
  if (!person) {
    return false;
  }
  const requestId = crypto.randomUUID();
  await update(scope, row, {
    ...slot.services,
    ...identity(person),
    status: 'pending',
    requestId,
    signupId: null,
    respondedAt: null,
    declineReason: null,
    attendance: null,
  });
  await scope.db.insert(delivery).values({
    id: crypto.randomUUID(),
    churchId: scope.churchId,
    positionId: row.id,
    requestId,
    reminder: false,
    locale: options.locale,
    outcome: 'queued',
  });
  await enqueue(scope, [
    {
      person,
      event: requestId,
      scope: {
        ...declineScope(rule, author),
        positions: [{ id: row.id, requestId, reviewed: { unavailable: false, overlap: false } }],
      },
      content: {
        kind: 'request',
        dates: mailingDates([{ row: draft, times: slot.times }]),
        team: row.name,
        name: author.name,
        body: rule.settings.requestText,
      },
    },
  ]);
  return true;
}

async function reopenAfterDecline(scope: ChurchScope, context: Context) {
  const { data, draft, row } = context;
  const { teamId } = row;
  if (!teamId) {
    return false;
  }
  const [rule] = await scope.db
    .select()
    .from(rules)
    .where(and(eq(rules.churchId, scope.churchId), eq(rules.teamId, teamId)))
    .for('share');
  const policy = rule && rule.declinePolicy;
  const author = rule && declineAuthor(data, rule);
  if (!rule || !policy || !author) {
    return false;
  }
  const access = staffingAccess({
    teams: data.teams,
    userId: author.userId,
    serviceTypeId: draft.serviceTypeId,
    target: row,
  });
  if (access.unlinked) {
    return false;
  }
  const now = Date.now();
  const slot = policy.mode === 'refill' ? opening({ data, draft, row, now }) : null;
  const duty = slot ?? coverageDuty({ draft, row, now });
  if (
    !duty ||
    (duty.coverage &&
      dutyScopeError({ order: draft.order, positions: context.positions, ...duty.coverage }))
  ) {
    return false;
  }
  if (slot && (await refill(scope, { ...context, author, rule, slot, now }))) {
    return true;
  }
  const offerId = crypto.randomUUID();
  await update(scope, row, { signupId: offerId });
  if (policy.mode === 'notify') {
    const people = await availableReplacements(scope, { ...context, times: duty.times });
    const dates = mailingDates([{ row: draft, times: duty.times }]);
    await enqueue(
      scope,
      people.map((person) => ({
        person,
        event: offerId,
        scope: {
          ...declineScope(rule, author),
          offerId,
          positions: [{ id: row.id, requestId: row.requestId }],
        },
        content: { kind: 'signup', dates, team: row.name },
      })),
    );
  }
  return false;
}

async function saveReply(
  scope: ChurchScope,
  options: Context & { times?: Pick<PlanTime, 'kind' | 'id'>[]; values: Partial<PositionRow> },
) {
  const { draft, row, positions, times, values } = options;
  const coverage = times && coverageServices({ draft, row, times });
  if (!coverage) {
    return await update(scope, row, values);
  }
  const { services } = coverage;
  // Keep the original request and acceptance without inheriting any remaining calls.
  const past = coverage.past && {
    ...coverage.past,
    calls: Object.fromEntries(
      draft.times.filter((slot) => slot.kind !== 'service').map((slot) => [slot.id, false]),
    ),
    attendance: null,
    substitute: null,
  };
  const remaining = { ...services, ...values, requestId: values.requestId ?? crypto.randomUUID() };
  const { order } = draft;
  const error = dutyScopeError({ order, positions, ...coverage });
  if (error === 'position_in_use' && past && values.status === 'declined') {
    // A past leader must keep the original position ID. A link spanning both parts blocks the split.
    const linked = { ...row, ...past };
    const conflict = dutyScopeError({ order, positions, next: linked, past: services });
    if (conflict) {
      return conflict;
    }
    await update(scope, row, past);
    const saved = { ...row, ...remaining, id: crypto.randomUUID() };
    await scope.db.insert(position).values(saved);
    return saved;
  }
  if (error) {
    return error;
  }
  if (past) {
    await scope.db.insert(position).values({ ...row, ...past, id: crypto.randomUUID() });
  }
  return await update(scope, row, remaining);
}

async function reply(
  scope: ChurchScope,
  context: Context & { times: PlanTime[] },
  change: Extract<VolunteerChange, { type: 'respond' | 'withdraw' }>,
): Promise<PlannerResult> {
  const { row, draft, data, actor } = context;
  if (row.status !== (change.type === 'withdraw' ? 'accepted' : 'pending')) {
    return 'conflict';
  }
  const response = change.type === 'withdraw' ? 'declined' : change.response;
  const access = staffingAccess({
    teams: data.teams,
    target: row,
    userId: actor.userId,
    serviceTypeId: draft.serviceTypeId,
  });
  // Directed invitations preserve the coordinator's existing warning review.
  if (response === 'accepted' && !access.eligible(actor.userId)) {
    return 'conflict';
  }
  const saved = await saveReply(scope, {
    ...context,
    times: change.type === 'withdraw' ? context.times : undefined,
    values: {
      status: response,
      respondedAt: new Date(),
      substitute: null,
      declineReason: change.reason ?? null,
      ...(response === 'declined' && {
        declinedUsers: [...new Set([...(row.declinedUsers ?? []), actor.userId])],
      }),
    },
  });
  if (typeof saved === 'string') {
    return saved;
  }
  // Do not reopen a new position split off from a linked leader.
  const refilled =
    response === 'declined' &&
    saved.id === row.id &&
    (await reopenAfterDecline(scope, { ...context, row: saved }));
  await notifyReply(scope, { ...draft, data, row: saved, response, refilled });
  return 'ok';
}

async function askSubstitute(
  scope: ChurchScope,
  context: Context,
  key: string,
): Promise<PlannerResult> {
  const { row, draft } = context;
  const choices = await substituteChoices(scope, context);
  const choice = choices?.find((candidate) => candidate.key === key);
  if (!choice) {
    return 'conflict';
  }
  const { person, times } = choice;
  const offerId = crypto.randomUUID();
  await update(scope, row, { substitute: { id: offerId, ...identity(person) } });
  await enqueue(scope, [
    {
      person,
      event: offerId,
      scope: { offerId, positions: [{ id: row.id, requestId: row.requestId }] },
      content: { kind: 'substitute', team: row.name, dates: mailingDates([{ row: draft, times }]) },
    },
  ]);
  return 'ok';
}

async function claim(
  scope: ChurchScope,
  context: Context,
  change: Extract<VolunteerChange, { type: 'signup' | 'answerSubstitute' }>,
): Promise<PlannerResult> {
  const { row, draft, actor, data } = context;
  const [offer] = await opportunities(scope, {
    actor,
    ids: [row.id],
    now: Date.now(),
    forReply: true,
  });
  const substitute = change.type === 'answerSubstitute';
  const decline = substitute && change.response === 'declined';
  if (
    !offer ||
    offer.offerId !== change.offerId ||
    offer.substitute !== substitute ||
    (offer.blocked && !decline)
  ) {
    return 'conflict';
  }
  const saved = await saveReply(scope, {
    ...context,
    times: decline ? undefined : offer.times,
    values: decline
      ? { substitute: null }
      : {
          ...identity(actor),
          requestId: crypto.randomUUID(),
          status: 'accepted',
          respondedAt: new Date(),
          attendance: null,
          substitute: null,
          signupId: null,
          declineReason: null,
        },
  });
  if (typeof saved === 'string') {
    return saved;
  }
  const owner = assignee(row, data.accounts);
  if (substitute && owner) {
    await enqueue(scope, [
      {
        person: owner,
        event: change.offerId,
        scope: { positions: [{ id: saved.id, requestId: saved.requestId }] },
        content: {
          kind: decline ? 'passed' : 'covered',
          dates: mailingDates([{ row: offer, times: offer.times }]),
          team: row.name,
        },
      },
    ]);
  }
  if (!decline) {
    await notifyReply(scope, {
      ...draft,
      data,
      row: saved,
      response: substitute ? 'replaced' : 'accepted',
    });
  }
  return 'ok';
}

function replyParticipants(context: Context, change: VolunteerChange) {
  const { actor, row, data } = context;
  const ids = [actor.userId];
  const declining =
    change.type === 'withdraw' || (change.type === 'respond' && change.response === 'declined');
  if ((change.type === 'askSubstitute' || declining) && row.teamId) {
    const members = data.teams.get(row.teamId)?.members ?? [];
    ids.push(...members.filter((member) => member.active).map((member) => member.userId));
  }
  if (row.userId) {
    ids.push(row.userId);
  }
  return ids;
}

export async function volunteerReply(
  scope: ChurchScope & { userId: string; locale: string },
  input: { change: VolunteerChange; draft: Draft; row?: PositionRow; positions: PositionRow[] },
): Promise<PlannerResult> {
  const { row, draft, change } = input;
  if (!row || draft.cancelled) {
    return 'conflict';
  }
  const data = await audience(scope, 'assignment');
  const actor = data.accounts.get(scope.userId);
  if (
    !actor ||
    !permitsType(actor.rights, draft.serviceTypeId) ||
    (actor.rights.restriction?.assignedOnly &&
      (change.type === 'signup' || change.type === 'answerSubstitute'))
  ) {
    return 'unavailable';
  }
  if ('requestId' in change && assignee(row, data.accounts) !== actor) {
    return 'conflict';
  }
  const context = { row, draft, actor, data, positions: input.positions, locale: scope.locale };
  await lockVolunteers(scope.db, replyParticipants(context, change));
  if (change.type === 'signup' || change.type === 'answerSubstitute') {
    return await claim(scope, context, change);
  }
  const { times } = remainingDuty({ ...draft, ...row, now: Date.now() });
  if (!times.length) {
    return 'conflict';
  }
  if (change.type === 'askSubstitute') {
    return await askSubstitute(scope, context, change.key);
  }
  if (change.type === 'cancelSubstitute') {
    if (row.status !== 'accepted' || row.substitute?.id !== change.offerId) {
      return 'conflict';
    }
    await update(scope, row, { substitute: null });
    return 'ok';
  }
  return await reply(scope, { ...context, times }, change);
}

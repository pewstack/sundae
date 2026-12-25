import { and, eq } from 'drizzle-orm';
import type { Opportunity, PlannerResult, VolunteerChange } from '../../contracts';
import { permitsType } from '../../permissions';
import { dutyScopeError, remainingDuty, serviceScope } from '../../Volunteers';
import type { plannerPlanTable as plan } from '../index';
import {
  plannerCommunicationRuleTable as rules,
  plannerDeliveryTable as delivery,
  plannerPositionTable as position,
} from '../index';
import { availableReplacements, coverageDuty, opportunities, substituteChoices } from './Coverage';
import { mailingDates } from './Mailing';
import { staffingAccess } from './Ministries';
import type { Account, Audience } from './Notices';
import { audience, canReopen, enqueue, identity } from './Notices';
import { opening, ranking } from './RankVolunteers';
import { notifyReply } from './ScheduleNotices';
import type { ChurchScope, PositionRow } from './Volunteers';
import { assignee, lockVolunteers } from './Volunteers';

type Draft = typeof plan.$inferSelect & { starts: Record<string, number> };
type Context = {
  draft: Draft;
  row: PositionRow;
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

// An explicit team policy can invite one warning-free volunteer. The ordinary
// request outbox rechecks the rule, membership and warnings before delivery.
async function refill(
  scope: ChurchScope,
  options: Context & {
    author: Account;
    rule: typeof rules.$inferSelect;
  },
) {
  const { data, draft, row, author, rule } = options;
  const now = Date.now();
  const slot = opening({ data, draft, row, now });
  if (!slot?.people.length || row.status !== 'declined') {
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
        teamId: rule.teamId,
        ruleVersion: rule.version,
        actor: identity(author),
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
  const author = policy && assignee(policy, data.accounts);
  const duty = coverageDuty({ draft, row, now: Date.now() });
  if (!rule || !policy || !author || !canReopen(data, teamId, author) || !duty) {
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
  if (policy.mode === 'refill' && (await refill(scope, { ...context, author, rule }))) {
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
          teamId,
          ruleVersion: rule.version,
          offerId,
          positions: [{ id: row.id, requestId: row.requestId }],
        },
        content: { kind: 'signup', dates, team: row.name },
      })),
    );
  }
  return false;
}

async function reply(
  scope: ChurchScope,
  context: Context,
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
  const saved = await update(scope, row, {
    status: response,
    respondedAt: new Date(),
    substitute: null,
    declineReason: change.reason ?? null,
    ...(response === 'declined' && {
      declinedUsers: [...new Set([...(row.declinedUsers ?? []), actor.userId])],
    }),
  });
  const refilled =
    response === 'declined' && (await reopenAfterDecline(scope, { ...context, row: saved }));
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

function serviceSelection(ids: string[]) {
  return ids.length > 1
    ? { serviceId: null, serviceIds: ids }
    : { serviceId: ids[0] ?? null, serviceIds: null };
}

function claimServices(options: {
  draft: Draft;
  row: PositionRow;
  positions: PositionRow[];
  offer: Opportunity;
}) {
  const { draft, row, positions, offer } = options;
  const offered = offer.times.filter((slot) => slot.kind === 'service').map((slot) => slot.id);
  const assigned =
    serviceScope(row) ??
    draft.times.filter((slot) => slot.kind === 'service').map((slot) => slot.id);
  const previous = assigned.filter((id) => !offered.includes(id));
  if (!previous.length) {
    return null;
  }
  const services = serviceSelection(offered);
  // Keep the original acceptance for history without inheriting any remaining team calls.
  const past = offer.substitute
    ? {
        ...row,
        ...serviceSelection(previous),
        id: crypto.randomUUID(),
        calls: Object.fromEntries(
          draft.times.filter((slot) => slot.kind !== 'service').map((slot) => [slot.id, false]),
        ),
        attendance: null,
        substitute: null,
      }
    : undefined;
  const error = dutyScopeError({
    order: draft.order,
    positions,
    next: { ...row, ...services },
    past,
  });
  return error ?? { services, past };
}

async function claim(
  scope: ChurchScope,
  context: Context & { positions: PositionRow[] },
  change: Extract<VolunteerChange, { type: 'signup' | 'answerSubstitute' }>,
): Promise<PlannerResult> {
  const { row, draft, actor, data } = context;
  const [offer] = await opportunities(scope, { actor, ids: [row.id], now: Date.now() });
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
  const coverage = decline ? null : claimServices({ ...context, offer });
  if (typeof coverage === 'string') {
    return coverage;
  }
  if (coverage?.past) {
    await scope.db.insert(position).values(coverage.past);
  }
  const saved = await update(
    scope,
    row,
    decline
      ? { substitute: null }
      : {
          ...coverage?.services,
          ...identity(actor),
          requestId: crypto.randomUUID(),
          status: 'accepted',
          respondedAt: new Date(),
          attendance: null,
          substitute: null,
          signupId: null,
          declineReason: null,
        },
  );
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
  const context = { row, draft, actor, data, locale: scope.locale };
  await lockVolunteers(scope.db, replyParticipants(context, change));
  if (change.type === 'signup' || change.type === 'answerSubstitute') {
    return await claim(scope, { ...context, positions: input.positions }, change);
  }
  if (!remainingDuty({ ...draft, ...row, now: Date.now() }).times.length) {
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
  return await reply(scope, context, change);
}

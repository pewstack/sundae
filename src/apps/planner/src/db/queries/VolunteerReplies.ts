import { and, eq } from 'drizzle-orm';
import type { PlannerResult, VolunteerChange } from '../../contracts';
import { remainingDuty } from '../../Volunteers';
import type { plannerPlanTable as plan } from '../index';
import { plannerCommunicationRuleTable as rules, plannerPositionTable as position } from '../index';
import { availableReplacements, coverageDuty, opportunities, substituteChoices } from './Coverage';
import { staffingAccess } from './Ministries';
import type { Account, Audience } from './Notices';
import { audience, canReopen, enqueue, identity } from './Notices';
import { notifyReply } from './ScheduleNotices';
import type { ChurchScope, PositionRow } from './Volunteers';
import { assignee, lockVolunteers } from './Volunteers';

type Draft = typeof plan.$inferSelect & { starts: Record<string, number> };
type Context = {
  draft: Draft;
  row: PositionRow;
  data: Audience;
  actor: Account;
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

// The plan is locked and the decline is recorded. Automatic refill can use the same
// candidate selection here before falling back to an open signup sheet.
async function reopenAfterDecline(scope: ChurchScope, context: Context) {
  const { data, draft, row } = context;
  const { teamId } = row;
  if (!teamId) {
    return;
  }
  const [rule] = await scope.db
    .select()
    .from(rules)
    .where(and(eq(rules.churchId, scope.churchId), eq(rules.teamId, teamId)))
    .for('share');
  const policy = rule && rule.declinePolicy;
  const author = policy && assignee(policy, data.accounts);
  if (
    !rule ||
    !policy ||
    !author ||
    !canReopen(data, teamId, author) ||
    !coverageDuty({ draft, row, now: Date.now() })
  ) {
    return;
  }
  const access = staffingAccess({
    teams: data.teams,
    userId: author.userId,
    serviceTypeId: draft.serviceTypeId,
    target: row,
  });
  if (access.unlinked) {
    return;
  }
  const offerId = crypto.randomUUID();
  await update(scope, row, { signupId: offerId });
  if (policy.mode === 'notify') {
    const people = await availableReplacements(scope, context);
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
        content: { kind: 'signup', dates: [draft.date], team: row.name },
      })),
    );
  }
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
  });
  await notifyReply(scope, { ...draft, data, row: saved, response });
  if (response === 'declined') {
    await reopenAfterDecline(scope, { ...context, row: saved });
  }
  return 'ok';
}

async function askSubstitute(
  scope: ChurchScope,
  context: Context,
  key: string,
): Promise<PlannerResult> {
  const { row, draft } = context;
  const choices = await substituteChoices(scope, context);
  const person = choices?.find((choice) => choice.key === key)?.person;
  if (!person) {
    return 'conflict';
  }
  const offerId = crypto.randomUUID();
  await update(scope, row, { substitute: { id: offerId, ...identity(person) } });
  await enqueue(scope, [
    {
      person,
      event: offerId,
      scope: { offerId, positions: [{ id: row.id, requestId: row.requestId }] },
      content: { kind: 'substitute', team: row.name, dates: [draft.date] },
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
  const saved = await update(
    scope,
    row,
    decline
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
  );
  const owner = assignee(row, data.accounts);
  if (substitute && owner) {
    await enqueue(scope, [
      {
        person: owner,
        event: change.offerId,
        scope: { positions: [{ id: saved.id, requestId: saved.requestId }] },
        content: { kind: decline ? 'passed' : 'covered', dates: [draft.date], team: row.name },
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

export async function volunteerReply(
  scope: ChurchScope & { userId: string },
  input: { change: VolunteerChange; draft: Draft; row?: PositionRow },
): Promise<PlannerResult> {
  const { row, draft, change } = input;
  if (!row || draft.cancelled) {
    return 'conflict';
  }
  const data = await audience(scope, 'assignment');
  const actor = data.accounts.get(scope.userId);
  if (!actor) {
    return 'unavailable';
  }
  if ('requestId' in change && assignee(row, data.accounts) !== actor) {
    return 'conflict';
  }
  const ids = [actor.userId];
  if (change.type === 'askSubstitute' && row.teamId) {
    const members = data.teams.get(row.teamId)?.members ?? [];
    ids.push(...members.filter((member) => member.active).map((member) => member.userId));
  }
  if (row.userId) {
    ids.push(row.userId);
  }
  await lockVolunteers(scope.db, ids);
  const context = { row, draft, actor, data };
  if (change.type === 'signup' || change.type === 'answerSubstitute') {
    return await claim(scope, context, change);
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

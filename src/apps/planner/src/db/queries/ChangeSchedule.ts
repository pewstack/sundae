import type { Database, DbExecutor } from '@sundae/libs/db';
import { and, eq, getTableColumns, isNull } from 'drizzle-orm';
import { sameWarnings } from '../../Availability';
import type {
  Dispatch,
  DutyScope,
  TeamCalls,
  Plan,
  PlannerResult,
  PositionWarnings,
  ReviewedPosition,
  ScheduleChange,
  VolunteerChange,
  PersonalChange,
  ScheduleEmail,
} from '../../contracts';
import { permitsType, canChangeSchedule, canSendForPosition } from '../../permissions';
import { scheduleChangeSchema } from '../../validations';
import { dutyScopeError, remainingDuty, validDuties } from '../../Volunteers';
import {
  plannerPlanTable as plan,
  plannerPositionTable as position,
  plannerDeliveryTable as delivery,
} from '../index';
import { changeAvailability } from './Availability';
import { calendarRevision } from './Calendar';
import { prepareCoverage, saveCoverage } from './ChangeCoverage';
import { coverageDuty, coverageServices } from './Coverage';
import { digest } from './Digest';
import { positionDates } from './Mailing';
import { ministries, staffingAccess, teamSlots } from './Ministries';
import type { Recipient } from './Notices';
import { enqueue, identity, preferences } from './Notices';
import { candidateWarnings } from './ReadCandidates';
import {
  dispatchOptions,
  lockLatestDelivery,
  matchesAssignment,
  reminderDeadline,
  scheduleStarts,
  warningsChanged,
} from './ReadSchedule';
import { volunteerReply } from './VolunteerReplies';
import type { ChurchScope, PositionRow } from './Volunteers';
import {
  roster,
  assignee,
  locksSchedule,
  lockVolunteers,
  positionsFor,
  vacant,
} from './Volunteers';

type Options = {
  db: Database;
  churchId: string;
  userId: string;
  locale: string;
  // Render before authorization so the digest covers the exact email given to dispatch.
  renderEmail?: (message: { reminder: boolean; locale: string }) => Promise<ScheduleEmail | null>;
  dispatch: Dispatch;
  reviewedWarnings?: (PositionWarnings | ReviewedPosition)[];
  change: unknown;
};
type Scope = ChurchScope & Pick<Options, 'userId' | 'locale' | 'reviewedWarnings'>;
type Target = Exclude<ScheduleChange, PersonalChange | VolunteerChange>;
type Booking = typeof delivery.$inferSelect;
type Claim = { message: Booking; previousRetriedAt?: Date | null };
type DeliveryTarget = Claim & { planId: string; email?: ScheduleEmail };
type Result = PlannerResult | Claim;
type Schedule = Pick<Plan, 'cancelled' | 'times' | 'starts'> & { teamCalls: TeamCalls };

function activeSchedule(
  draft: Schedule,
  row: DutyScope & { attendance?: PositionRow['attendance'] },
) {
  return !draft.cancelled && remainingDuty({ ...draft, ...row, now: Date.now() }).times.length > 0;
}

function positionTarget(scope: ChurchScope, row: PositionRow) {
  return and(eq(position.churchId, scope.churchId), eq(position.id, row.id));
}

async function staleWarnings(
  scope: ChurchScope & Pick<Options, 'userId' | 'reviewedWarnings'>,
  target: { row: PositionRow; accounts: Awaited<ReturnType<typeof roster>>; booked?: boolean },
) {
  const { row, accounts } = target;
  const reviewed = scope.reviewedWarnings?.find((entry) => entry.id === row.id);
  if (!reviewed) {
    return true;
  }
  // Booking a request changes assigned to pending before dispatch rechecks the warnings.
  const expected =
    target.booked && 'status' in reviewed && reviewed.status === 'assigned'
      ? { ...reviewed, status: 'pending' as const }
      : reviewed;
  return await warningsChanged({ ...scope, planId: row.planId, accounts }, [expected]);
}

async function prepareMessage(
  scope: Scope,
  change: Extract<Target, { type: 'remove' | 'request' | 'remind' | 'retry' }>,
  row: PositionRow,
): Promise<Result> {
  const { db, churchId, locale } = scope;
  const requestId = row.requestId ?? crypto.randomUUID();
  const latest = row.requestId ? await lockLatestDelivery(scope, requestId) : undefined;
  const { canRetry, canRemind } = dispatchOptions(latest);
  if (change.type === 'retry') {
    if (row.status !== 'pending' || !latest || !canRetry) {
      return 'conflict';
    }
    // Keep the original key and expiry, but give each retry its own claim.
    const retriedAt = new Date(Math.max(Date.now(), (latest.retriedAt?.getTime() ?? 0) + 1));
    const [claimed] = await db
      .update(delivery)
      .set({ outcome: 'sending', retriedAt, retryAt: null })
      .where(eq(delivery.id, latest.id))
      .returning();
    return claimed ? { message: claimed, previousRetriedAt: latest.retriedAt } : 'conflict';
  }
  if (change.type === 'request' && row.status === 'assigned') {
    await db
      .update(position)
      .set({ requestId, status: 'pending', automatic: null })
      .where(positionTarget(scope, row));
  } else if (change.type !== 'remind' || row.status !== 'pending' || !canRemind) {
    return 'conflict';
  }
  const person = row.userId && row.membership && { userId: row.userId, membership: row.membership };
  const prefs = person && (await preferences(scope, person));
  const [created] = await db
    .insert(delivery)
    .values({
      id: crypto.randomUUID(),
      churchId,
      positionId: row.id,
      requestId,
      outcome: 'sending',
      reminder: change.type === 'remind',
      locale: prefs ? prefs.locale : locale,
      // Empty means no provider attempt yet. Null is reserved for unknown legacy payloads.
      payloadDigest: '',
    })
    .returning();
  return created ? { message: created } : 'failed';
}

async function addPosition(options: {
  scope: Scope;
  draft: typeof plan.$inferSelect & Schedule;
  positions: PositionRow[];
  change: Extract<Target, { type: 'position' | 'ministry' }>;
}): Promise<PlannerResult> {
  const { scope, draft, positions, change } = options;
  const { db, churchId } = scope;

  if (positions.length >= 100 || !validDuties(change, draft.times)) {
    return 'invalid';
  }
  if (!activeSchedule(draft, change)) {
    return 'conflict';
  }
  if (change.type === 'ministry') {
    const teams = await ministries({ ...scope, ids: [change.teamId], lock: 'share' });
    const team = teams.get(change.teamId);
    if (
      !team?.serviceTypeIds.includes(draft.serviceTypeId) ||
      team.version !== change.teamVersion
    ) {
      return 'conflict';
    }
    const slots = teamSlots({
      team,
      existing: positions,
      serviceId: change.serviceId,
      serviceIds: change.serviceIds,
      calls: change.calls,
      teamPositionId: change.teamPositionId,
    });
    if (!slots.length) {
      return 'invalid';
    }
    if (positions.length + slots.length > 100) {
      return 'position_limit';
    }
    await db
      .insert(position)
      .values(slots.map((slot) => ({ ...slot, churchId, planId: draft.id })));
    return 'ok';
  }
  await db.insert(position).values({
    churchId,
    id: crypto.randomUUID(),
    planId: draft.id,
    name: change.name,
    group: change.group,
    serviceId: change.serviceId,
    serviceIds: change.serviceIds,
    calls: change.calls,
  });
  return 'ok';
}

function assignmentCoverage(options: { draft: Schedule; target: PositionRow; clearing: boolean }) {
  const { draft, target, clearing } = options;
  if (clearing && target.status !== 'accepted') {
    return null;
  }
  const attendance = clearing ? target.attendance : null;
  const { times } = remainingDuty({ ...draft, ...target, attendance, now: Date.now() });
  if (!clearing && (draft.cancelled || !times.length)) {
    return 'conflict' as const;
  }
  // Clearing an entirely elapsed position remains possible to unlock a past plan.
  return times.length ? coverageServices({ draft, row: target, times }) : null;
}

async function assign(options: {
  scope: Scope;
  draft: typeof plan.$inferSelect & Schedule;
  change: Extract<Target, { type: 'assign' }>;
  target: PositionRow;
  positions: PositionRow[];
  accounts: Awaited<ReturnType<typeof roster>>;
}): Promise<PlannerResult> {
  const { scope, draft, change, target, accounts } = options;
  const { db } = scope;
  const current = assignee(target, accounts);
  const previous = scope.reviewedWarnings?.find((entry) => entry.id === target.id);
  if (!vacant(target) && !matchesAssignment(previous, { position: target, user: current })) {
    return 'conflict';
  }
  const member = change.userId ? accounts.get(change.userId) : undefined;
  if (change.userId && !member) {
    return 'invalid';
  }
  if (member && current === member && target.status !== 'declined') {
    return 'conflict';
  }
  if (member) {
    await lockVolunteers(db, [member.userId]);
    // Older clients review warnings on the assigned position before sending.
    const reviewed = change.reviewedWarnings;
    if (reviewed) {
      const warnings = await candidateWarnings(scope, {
        draft,
        target,
        accounts,
        users: [member.userId],
      });
      const flags = warnings?.(member.userId);
      if (!flags || !sameWarnings(flags, reviewed)) {
        return 'conflict';
      }
    }
  }
  const coverage = assignmentCoverage({ draft, target, clearing: !member });
  if (coverage === 'conflict') {
    return coverage;
  }
  const assignment = prepareCoverage({
    draft,
    row: target,
    positions: options.positions,
    coverage,
    values: {
      attendance: null,
      userId: change.userId,
      membership: member?.membership ?? null,
      status: member ? 'assigned' : null,
      respondedAt: null,
      requestId: null,
      signupId: null,
      declineReason: null,
      automatic: null,
      declinedUsers: null,
      substitute: null,
    },
  });
  if (typeof assignment === 'string') {
    return assignment;
  }
  await saveCoverage(scope, [assignment]);
  return 'ok';
}

function canChangePosition(draft: Schedule, options: { change: Target; target: PositionRow }) {
  const { change, target } = options;
  if (change.type === 'remove') {
    return !draft.cancelled && vacant(target);
  }
  if (change.type === 'assign' && change.userId === null) {
    return draft.cancelled ? locksSchedule(target) : !vacant(target);
  }
  if (change.type === 'attendance' || change.type === 'duties') {
    return !draft.cancelled;
  }
  return activeSchedule(draft, target);
}

async function scheduleAccounts(
  scope: Scope,
  options: { change: Target; target: PositionRow | undefined },
) {
  const { userId } = scope;
  const { change, target } = options;
  const ids = target?.userId ? [userId, target.userId] : [userId];
  if (change.type === 'assign' && change.userId) {
    ids.push(change.userId);
  }
  return await roster({ ...scope, lock: 'assignment' }, ids);
}

async function slotAccess(
  scope: ChurchScope & { userId: string },
  options: {
    accounts: Awaited<ReturnType<typeof roster>>;
    target?: PositionRow;
    serviceTypeId: string;
  },
) {
  const { target, accounts, serviceTypeId } = options;
  const teams = await ministries({
    ...scope,
    accounts,
    ids: target?.teamId ? [target.teamId] : [],
    lock: 'share',
  });
  return staffingAccess({
    teams,
    userId: scope.userId,
    serviceTypeId,
    target: target ?? {},
  });
}

async function changeTeamCalls(options: {
  scope: Scope;
  draft: typeof plan.$inferSelect & Schedule;
  positions: PositionRow[];
  change: Extract<Target, { type: 'teamCalls' }>;
}): Promise<PlannerResult> {
  const { scope, draft, positions, change } = options;
  const { teamId, calls } = change;
  if (draft.cancelled || !validDuties({ serviceId: null, calls }, draft.times)) {
    return 'invalid';
  }
  const teams = await ministries({ ...scope, ids: [teamId], lock: 'share' });
  if (!teams.get(teamId)?.serviceTypeIds.includes(draft.serviceTypeId)) {
    return 'team_unlinked';
  }
  if (
    positions.some((row) => row.teamId === teamId && (row.requestId !== null || locksSchedule(row)))
  ) {
    return 'schedule_locked';
  }
  if (positions.some((row) => row.teamId === teamId && row.signupId)) {
    await scope.db
      .update(position)
      .set({ signupId: null })
      .where(
        and(
          eq(position.churchId, scope.churchId),
          eq(position.planId, draft.id),
          eq(position.teamId, teamId),
        ),
      );
  }
  const { [teamId]: _previous, ...teamCalls } = draft.teamCalls;
  if (Object.keys(calls).length) {
    teamCalls[teamId] = calls;
  }
  await scope.db
    .update(plan)
    .set({ teamCalls })
    .where(and(eq(plan.churchId, scope.churchId), eq(plan.id, draft.id)));
  return 'ok';
}

async function changeDuties(options: {
  scope: Scope;
  draft: typeof plan.$inferSelect & Schedule;
  positions: PositionRow[];
  target: PositionRow;
  change: Extract<Target, { type: 'attendance' | 'duties' }>;
  accounts: Awaited<ReturnType<typeof roster>>;
}): Promise<PlannerResult> {
  const { scope, draft, target, positions, change, accounts } = options;
  if (target.requestId || locksSchedule(target)) {
    return 'schedule_locked';
  }
  const { calls } = change;
  const rules = Object.keys(calls).length ? calls : null;
  if (change.type === 'attendance') {
    if (target.status !== 'assigned' || !assignee(target, accounts)) {
      return 'conflict';
    }
    const next = { ...target, attendance: rules };
    if (!validDuties(next, draft.times) || !activeSchedule(draft, next)) {
      return 'invalid';
    }
    await scope.db.update(position).set({ attendance: rules }).where(positionTarget(scope, target));
    return 'ok';
  }
  const fields = {
    signupId: null,
    serviceId: change.serviceId,
    serviceIds: change.serviceIds ?? null,
    calls: rules,
  };
  const next = { ...target, ...fields };
  if (!validDuties(next, draft.times) || !activeSchedule(draft, next)) {
    return 'invalid';
  }
  const error = dutyScopeError({ order: draft.order, positions, next });
  if (error) {
    return error;
  }
  await scope.db.update(position).set(fields).where(positionTarget(scope, target));
  return 'ok';
}

async function changeSheet(options: {
  scope: Scope;
  draft: typeof plan.$inferSelect & Schedule;
  target: PositionRow;
  positions: PositionRow[];
  change: Extract<Target, { type: 'sheet' }>;
  access: ReturnType<typeof staffingAccess>;
}): Promise<PlannerResult> {
  const { scope, draft, change, target, access, positions } = options;
  const { db } = scope;
  if (
    !target.teamId ||
    (target.status !== 'declined' && !vacant(target)) ||
    change.open === Boolean(target.signupId) ||
    (change.open && access.unlinked)
  ) {
    return 'conflict';
  }
  if (change.open) {
    const duty = coverageDuty({ draft, row: target, now: Date.now() });
    if (!duty) {
      return 'conflict';
    }
    const error =
      duty.coverage && dutyScopeError({ order: draft.order, positions, ...duty.coverage });
    if (error) {
      return error;
    }
  }
  await db
    .update(position)
    .set({ signupId: change.open ? crypto.randomUUID() : null })
    .where(positionTarget(scope, target));
  return 'ok';
}

async function editPosition(options: {
  scope: Scope;
  draft: typeof plan.$inferSelect & Schedule;
  target: PositionRow;
  positions: PositionRow[];
  change: Exclude<
    Target,
    { type: 'position' | 'ministry' | 'teamCalls' | 'attendance' | 'duties' }
  >;
  accounts: Awaited<ReturnType<typeof roster>>;
  access: ReturnType<typeof staffingAccess>;
}): Promise<Result> {
  const { scope, draft, change, target, accounts, access } = options;
  const { db } = scope;
  if (change.type === 'sheet') {
    return await changeSheet({ ...options, change });
  }
  if (change.type === 'regroup') {
    if (target.teamId) {
      return 'invalid';
    }
    await db
      .update(position)
      .set({ group: change.group ?? null })
      .where(positionTarget(scope, target));
    return 'ok';
  }
  if (change.type === 'remove') {
    if (draft.media.some((pin) => pin.positionId === target.id)) {
      return 'position_has_files';
    }
    if (draft.order.items.some((item) => item.positionId === target.id)) {
      return 'position_in_use';
    }
    await db.delete(position).where(positionTarget(scope, target));
    return 'ok';
  }
  if (change.type === 'assign') {
    const candidate = change.userId && accounts.get(change.userId);
    if (
      change.userId &&
      (!candidate ||
        !permitsType(candidate.rights, draft.serviceTypeId) ||
        !access.eligible(change.userId))
    ) {
      return 'invalid';
    }
    return await assign({ ...options, change });
  }
  const recipient = assignee(target, accounts);
  if (
    !recipient ||
    !permitsType(recipient.rights, draft.serviceTypeId) ||
    !target.userId ||
    !access.eligible(target.userId) ||
    (await staleWarnings(scope, { row: target, accounts }))
  ) {
    return 'conflict';
  }
  return await prepareMessage(scope, change, target);
}

async function notifyRequest(
  scope: Scope,
  input: {
    target: PositionRow;
    accounts: Awaited<ReturnType<typeof roster>>;
    actor: Recipient;
    message: Booking;
    draft: Pick<Plan, 'date' | 'times' | 'starts'>;
  },
) {
  const { target, accounts, actor, message, draft } = input;
  const warning = scope.reviewedWarnings?.find((row) => row.id === target.id);
  const person = assignee(target, accounts);
  if (person) {
    await enqueue(scope, [
      {
        person,
        event: message.id,
        skipEmail: true,
        scope: {
          actor: identity(actor),
          positions: [
            {
              id: target.id,
              requestId: message.requestId,
              reviewed: warning && {
                overlap: warning.overlap,
                unavailable: warning.unavailable,
                preferences: warning.preferences,
              },
            },
          ],
        },
        content: {
          kind: message.reminder ? 'reminder' : 'request',
          dates: positionDates(draft, target),
        },
      },
    ]);
  }
}

async function apply(options: {
  scope: Scope;
  change: Target;
  draft: typeof plan.$inferSelect & Schedule;
  positions: PositionRow[];
  target: PositionRow | undefined;
}): Promise<Result> {
  const { scope, change, draft, positions, target } = options;
  const { userId } = scope;
  if (target && !canChangePosition(draft, { change, target })) {
    return 'conflict';
  }
  const accounts = await scheduleAccounts(scope, { change, target });
  const actor = accounts.get(userId);
  if (!actor || !permitsType(actor.rights, draft.serviceTypeId)) {
    return 'unavailable';
  }
  const access = await slotAccess(scope, { accounts, target, serviceTypeId: draft.serviceTypeId });
  if (!canChangeSchedule(actor.rights, change, access.led)) {
    return 'unavailable';
  }
  if (change.type === 'teamCalls') {
    return await changeTeamCalls({ scope, draft, positions, change });
  }
  if (change.type === 'position' || change.type === 'ministry') {
    return await addPosition({ scope, draft, positions, change });
  }
  if (!target) {
    return 'conflict';
  }
  if (change.type === 'attendance' || change.type === 'duties') {
    return await changeDuties({ scope, draft, positions, target, change, accounts });
  }
  const result = await editPosition({ scope, draft, change, target, positions, accounts, access });
  if (typeof result === 'object' && change.type !== 'retry') {
    await notifyRequest(scope, {
      target,
      accounts,
      actor,
      message: result.message,
      draft,
    });
  }
  return result;
}

function schedulePlan(scope: ChurchScope, id: string) {
  return and(eq(plan.churchId, scope.churchId), eq(plan.id, id), eq(plan.archived, false));
}

async function commitChange(scope: Scope, change: ScheduleChange): Promise<Result> {
  const { db, churchId } = scope;
  if (!('id' in change)) {
    return await changeAvailability(scope, change);
  }
  const [draft] = await db
    .select({ ...getTableColumns(plan), starts: scheduleStarts })
    .from(plan)
    .where(schedulePlan(scope, change.id))
    .for('update');
  if (!draft || ('version' in change && change.version !== draft.version)) {
    return 'conflict';
  }
  const positions = await positionsFor(scope, draft.id);
  const target = positions.find((row) => {
    if ('requestId' in change) {
      return row.requestId === change.requestId;
    }
    return 'positionId' in change && row.id === change.positionId;
  });
  const result =
    'requestId' in change || 'offerId' in change
      ? await volunteerReply(scope, { change, draft, row: target, positions })
      : await apply({ scope, change, draft, positions, target });
  if (result === 'ok' || typeof result === 'object') {
    const calendarChanged =
      change.type === 'signup' ||
      change.type === 'withdraw' ||
      ((change.type === 'respond' || change.type === 'answerSubstitute') &&
        change.response === 'accepted') ||
      (change.type === 'assign' && target?.status === 'accepted');
    await db
      .update(plan)
      .set({ version: draft.version + 1, ...(calendarChanged && calendarRevision(draft)) })
      .where(and(eq(plan.id, draft.id), eq(plan.churchId, churchId)));
  }
  return result;
}

function deliveryClaim(message: Booking) {
  return and(
    eq(delivery.churchId, message.churchId),
    eq(delivery.id, message.id),
    eq(delivery.requestId, message.requestId),
    eq(delivery.positionId, message.positionId),
    eq(delivery.outcome, 'sending'),
    message.retriedAt ? eq(delivery.retriedAt, message.retriedAt) : isNull(delivery.retriedAt),
  );
}

function ownsClaim(latest: Booking | undefined, message: Booking): latest is Booking {
  return (
    latest?.id === message.id &&
    latest.positionId === message.positionId &&
    latest.outcome === 'sending' &&
    latest.retriedAt?.getTime() === message.retriedAt?.getTime()
  );
}

async function finishDelivery(options: {
  db: DbExecutor;
  message: Booking;
  outcome: Exclude<Booking['outcome'], 'sending'>;
  retryAt?: Date;
  retriedAt?: Date | null;
}) {
  const { db, message, outcome, retryAt, retriedAt } = options;
  await db.update(delivery).set({ outcome, retryAt, retriedAt }).where(deliveryClaim(message));
}

async function bindPayload(db: DbExecutor, target: DeliveryTarget & { to: string }) {
  const { message, to, email, previousRetriedAt } = target;
  const fingerprint = await digest(
    JSON.stringify([
      message.id,
      to,
      message.locale,
      message.reminder,
      email?.from,
      email?.subject,
      email?.text,
    ]),
  );
  if (message.payloadDigest === '') {
    await db.update(delivery).set({ payloadDigest: fingerprint }).where(deliveryClaim(message));
  } else if (message.payloadDigest !== fingerprint) {
    // A changed message must use a fresh key. Undo the unused manual claim so it
    // cannot move the reminder deadline beyond the last real provider attempt.
    const retriedAt = previousRetriedAt === undefined ? message.retriedAt : previousRetriedAt;
    await finishDelivery({
      db,
      message,
      outcome: 'superseded',
      retriedAt,
      retryAt: reminderDeadline({ ...message, retriedAt }),
    });
    return false;
  }
  return true;
}

async function emailMuted(scope: ChurchScope, recipient: Recipient, reminder: boolean) {
  const prefs = await preferences(scope, recipient);
  return prefs && (!prefs.email || (reminder && !prefs.reminders));
}

// Release the locks before each provider call and any retry delay.
async function authorizeDelivery(options: Options, target: DeliveryTarget) {
  const { planId, message, email } = target;
  type Payload = Parameters<Dispatch>[0] | PlannerResult;
  return await options.db.transaction<Payload>(async (db) => {
    const { churchId, userId } = options;
    // Undo an unused manual retry. Rechecks after a provider attempt omit previousRetriedAt.
    const blocked = { db, message, retriedAt: target.previousRetriedAt };
    const scope = { db, churchId, userId, reviewedWarnings: options.reviewedWarnings };
    const [active] = await db
      .select({
        serviceTypeId: plan.serviceTypeId,
        times: plan.times,
        teamCalls: plan.teamCalls,
        starts: scheduleStarts,
        cancelled: plan.cancelled,
      })
      .from(plan)
      .where(schedulePlan(scope, planId))
      .for('update');
    const latest = await lockLatestDelivery(scope, message.requestId);
    if (!active || !ownsClaim(latest, message)) {
      await finishDelivery({ ...blocked, outcome: 'superseded' });
      return 'conflict';
    }
    const positions = await positionsFor(scope, planId);
    const row = positions.find((item) => item.id === message.positionId);
    if (
      !row?.userId ||
      row.requestId !== message.requestId ||
      row.status !== 'pending' ||
      !activeSchedule(active, row)
    ) {
      await finishDelivery({ ...blocked, outcome: 'superseded' });
      return 'conflict';
    }
    const accounts = await roster({ ...scope, lock: 'dispatch' }, [userId, row.userId]);
    const recipient = assignee(row, accounts);
    const access = await slotAccess(scope, {
      accounts,
      target: row,
      serviceTypeId: active.serviceTypeId,
    });
    const rights = accounts.get(userId)?.rights;
    const canSend =
      rights && permitsType(rights, active.serviceTypeId) && canSendForPosition(rights, access.led);
    if (
      !canSend ||
      !recipient ||
      !permitsType(recipient.rights, active.serviceTypeId) ||
      !access.eligible(recipient.userId) ||
      (await staleWarnings(scope, { row, accounts, booked: true }))
    ) {
      await finishDelivery({ ...blocked, outcome: 'failed' });
      return canSend ? 'conflict' : 'unavailable';
    }
    if (await emailMuted(scope, recipient, message.reminder)) {
      await finishDelivery({ ...blocked, outcome: 'muted' });
      return 'ok';
    }
    if (!recipient.verifiedEmail) {
      await finishDelivery({ ...blocked, outcome: 'unverified' });
      return 'ok';
    }
    if (!(await bindPayload(db, { ...target, message: latest, to: recipient.verifiedEmail }))) {
      return 'conflict';
    }
    return {
      to: recipient.verifiedEmail,
      idempotencyKey: message.id,
      reminder: message.reminder,
      locale: message.locale,
      email,
    };
  });
}

async function deliver(options: Options, target: DeliveryTarget): Promise<PlannerResult> {
  const { planId, message } = target;
  const email = await options
    .renderEmail?.({ locale: message.locale, reminder: message.reminder })
    .catch(() => null);
  if (email === null) {
    await finishDelivery({
      db: options.db,
      message,
      outcome: 'failed',
      retriedAt: target.previousRetriedAt,
    });
    return 'ok';
  }
  const payload = await authorizeDelivery(options, { ...target, email });
  if (typeof payload === 'string') {
    return payload;
  }
  let stopped: PlannerResult | undefined;
  const canRetry = async () => {
    const current = await authorizeDelivery(options, { planId, message, email });
    if (typeof current === 'string') {
      stopped = current;
      return false;
    }
    return true;
  };
  const result = await options.dispatch(payload, canRetry).catch(() => 'failed' as const);
  if (stopped) {
    return stopped;
  }
  await finishDelivery({
    db: options.db,
    message: target.message,
    retriedAt: result === 'unconfigured' ? target.previousRetriedAt : undefined,
    ...(typeof result === 'string' ? { outcome: result } : result),
  });
  return 'ok';
}

export async function changeSchedule(options: Options): Promise<PlannerResult> {
  const parsed = scheduleChangeSchema.safeParse(options.change);
  if (!parsed.success) {
    return 'invalid';
  }
  const change = parsed.data;
  const { userId, churchId, locale, reviewedWarnings } = options;
  const result = await options.db.transaction(
    async (db) => await commitChange({ db, userId, churchId, locale, reviewedWarnings }, change),
  );
  if (typeof result === 'string') {
    return result;
  }
  return 'id' in change ? await deliver(options, { planId: change.id, ...result }) : 'failed';
}

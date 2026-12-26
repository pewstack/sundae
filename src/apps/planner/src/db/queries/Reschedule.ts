import { sql } from 'drizzle-orm';
import type { PlanEdit, PlanTime, ReschedulePosition, RescheduleReview } from '../../contracts';
import type { PlannerRights } from '../../permissions';
import {
  canAssignPosition,
  canSendForPosition,
  delegatedLeader,
  permitsType,
} from '../../permissions';
import { dateAtOffset } from '../../Schedule';
import type { LeaderOrder } from '../../Volunteers';
import { dutyTimes, remainingTimes, serviceScope, slotMinutes } from '../../Volunteers';
import { plannerDeliveryTable as delivery, plannerRescheduleTable as history } from '../index';
import type { plannerPlanTable } from '../index';
import { legacyArrival } from './Calendar';
import type { PositionChange } from './ChangeCoverage';
import { prepareCoverage, saveCoverage } from './ChangeCoverage';
import { coverageServices } from './Coverage';
import { digest } from './Digest';
import { dutyWarnings } from './DutyWarnings';
import { staffingAccess } from './Ministries';
import type { Audience, Enqueue } from './Notices';
import { audience, enqueue, identity } from './Notices';
import type { ChurchScope, PositionRow } from './Volunteers';
import { assignee, locksSchedule, lockVolunteers } from './Volunteers';

type Draft = typeof plannerPlanTable.$inferSelect;
type Schedule = RescheduleReview['before'];
type Scope = ChurchScope & { userId: string; rights: PlannerRights; locale?: string };

function timetable(plan: Schedule): Schedule {
  const { date, timezone, venue, times } = plan;
  return { date, timezone, venue, times };
}

function slotIds(times: PlanTime[]) {
  return times.map((slot) => slot.id);
}

// Match stable slot IDs, not array order, labels or the legacy omission of default lengths.
function clocks(schedule: Schedule, times: PlanTime[]) {
  return JSON.stringify(
    times
      .toSorted((a, b) => a.id.localeCompare(b.id))
      .map((slot) => [
        slot.id,
        slot.kind,
        dateAtOffset(schedule.date, slot.dayOffset),
        slot.time,
        slotMinutes(slot),
      ]),
  );
}

export function changedSchedule(current: Schedule, next: Schedule) {
  return (
    current.date !== next.date ||
    current.timezone !== next.timezone ||
    current.venue !== next.venue ||
    clocks(current, current.times) !== clocks(next, next.times) ||
    current.times.some(
      (slot) => slot.optIn !== next.times.find((time) => time.id === slot.id)?.optIn,
    )
  );
}

export function scheduleImpact(options: {
  current: Draft & { starts: Record<string, number> };
  next: PlanEdit;
  positions: PositionRow[];
}) {
  const { current, next, positions } = options;
  const { starts } = current;
  const now = Date.now();
  const before = timetable(current);
  const after = timetable(next);
  const callChanges: PositionChange[] = [];
  const duties = positions.map((row) => {
    const rules = { ...row, teamCalls: current.teamCalls };
    const previous = dutyTimes(before.times, rules);
    // A completed service kept after a split must not inherit new calls or venue changes.
    const finished =
      row.status === 'accepted' &&
      serviceScope(row) !== null &&
      previous.length > 0 &&
      !remainingTimes({ times: previous, starts, now }).times.length;
    if (finished) {
      const previousIds = new Set(slotIds(previous));
      const added = dutyTimes(after.times, rules).filter(
        (slot) => slot.kind !== 'service' && !previousIds.has(slot.id),
      );
      if (added.length) {
        rules.calls = {
          ...row.calls,
          ...Object.fromEntries(added.map((slot) => [slot.id, false])),
        };
        callChanges.push({ id: row.id, values: { calls: rules.calls }, remaining: rules });
      }
    }
    const proposed = dutyTimes(after.times, rules);
    const changed =
      (!finished && before.venue !== after.venue) ||
      before.timezone !== after.timezone ||
      clocks(before, previous) !== clocks(after, proposed) ||
      // Legacy arrivals without an explicit default are omitted from calendar feeds.
      previous.some((slot) => {
        const match = proposed.find((time) => time.id === slot.id);
        return match && legacyArrival(slot, rules) !== legacyArrival(match, rules);
      });
    // A replacement inherits the position's defaults, not the current person's exceptions.
    const defaults = { ...rules, attendance: null };
    const closeOffer =
      current.serviceTypeId !== next.serviceTypeId ||
      changed ||
      ((row.substitute ?? row.signupId) &&
        row.attendance &&
        clocks(before, dutyTimes(before.times, defaults)) !==
          clocks(after, dutyTimes(after.times, defaults)));
    return { row, previous, proposed, changed, closeOffer };
  });
  const affected = duties.filter(({ row, changed }) => changed && row.status);
  return { before, after, starts, duties, affected, callChanges };
}

type Impact = ReturnType<typeof scheduleImpact>;
type Review = {
  data: Audience;
  preview: RescheduleReview;
  proposed: Awaited<ReturnType<typeof warnings>>;
};

async function proposedStarts(scope: Scope, schedule: Schedule) {
  const result = await scope.db.execute<{ starts: Record<string, number> }>(sql`
    SELECT jsonb_object_agg(slot->>'id', 1000 * extract(epoch FROM
        ((${schedule.date}::date + coalesce((slot->>'dayOffset')::int, 0) + (slot->>'time')::time) AT TIME ZONE ${schedule.timezone}))) AS starts
      FROM jsonb_array_elements(${JSON.stringify(schedule.times)}::jsonb) AS slot`);
  return result.rows[0]?.starts ?? {};
}

async function warnings(
  scope: Scope,
  options: {
    accounts: Audience['accounts'];
    impact: Impact;
    side: 'previous' | 'proposed';
    now: number;
  },
) {
  const { accounts, impact, side, now } = options;
  const schedule = side === 'previous' ? impact.before : impact.after;
  const starts = side === 'previous' ? impact.starts : await proposedStarts(scope, schedule);
  const proposals = impact.duties.flatMap((duty) => {
    const { row } = duty;
    const person = assignee(row, accounts);
    if (!person || !row.status || row.status === 'declined') {
      return [];
    }
    const { times, intervals } = remainingTimes({ starts, times: duty[side], now });
    return [
      {
        id: row.id,
        planId: row.planId,
        userId: person.userId,
        teamId: row.teamId,
        timezone: schedule.timezone,
        times,
        intervals,
      },
    ];
  });
  // Replace the entire old plan including unchanged duties, so a person never conflicts
  // with their former booking and two positions on this plan still see each other.
  const lookup = await dutyWarnings(scope, {
    accounts,
    users: [...new Set(proposals.map((row) => row.userId))],
    omitPlanId: proposals[0]?.planId,
    proposals,
    now,
  });
  return new Map(
    proposals.map((duty) => [
      duty.id,
      {
        warnings: lookup(duty),
        times: duty.times,
        intervals: duty.intervals,
      },
    ]),
  );
}

function elapsedServices(times: PlanTime[], remaining: PlanTime[]) {
  const active = new Set(slotIds(remaining));
  return times.filter((slot) => slot.kind === 'service' && !active.has(slot.id));
}

// A single acceptance can cover both completed and upcoming services. Compare
// both sides so a move cannot erase a past service or backdate a new one.
function changesAcceptedHistory(options: {
  impact: Impact;
  duty: Impact['duties'][number];
  remainingBefore: PlanTime[];
  remainingAfter: PlanTime[];
}) {
  const { impact, duty, remainingBefore, remainingAfter } = options;
  if (!duty.changed || duty.row.status !== 'accepted') {
    return false;
  }
  const previous = elapsedServices(duty.previous, remainingBefore);
  const proposed = elapsedServices(duty.proposed, remainingAfter);
  return (
    (previous.length > 0 || proposed.length > 0) &&
    (impact.before.timezone !== impact.after.timezone ||
      clocks(impact.before, previous) !== clocks(impact.after, proposed))
  );
}

export async function reviewImpact(
  scope: Scope,
  options: {
    impact: Impact;
    edit: PlanEdit;
    cancelled: boolean;
  },
): Promise<Review | 'reschedule_access' | 'unavailable'> {
  const { impact, edit, cancelled } = options;
  const data = await audience(scope, 'assignment');
  const actor = data.accounts.get(scope.userId);
  if (!actor?.rights.canEditDetails || !scope.rights.canEditDetails) {
    return 'unavailable';
  }
  const eligible = new Set<string>();
  for (const { row } of impact.affected) {
    const access = staffingAccess({
      teams: data.teams,
      userId: actor.userId,
      serviceTypeId: edit.serviceTypeId,
      target: row,
    });
    if (
      ![actor.rights, scope.rights].every(
        (rights) =>
          canAssignPosition(rights, access.led) &&
          (!locksSchedule(row) || canSendForPosition(rights, access.led)),
      )
    ) {
      return 'reschedule_access';
    }
    const person = assignee(row, data.accounts);
    if (
      person &&
      permitsType(person.rights, edit.serviceTypeId) &&
      access.eligible(person.userId)
    ) {
      eligible.add(row.id);
    }
  }
  await lockVolunteers(
    scope.db,
    impact.duties.flatMap(({ row }) => (row.userId ? [row.userId] : [])),
  );
  const optionsForWarnings = { accounts: data.accounts, impact, now: Date.now() };
  const existing = await warnings(scope, { ...optionsForWarnings, side: 'previous' });
  const proposed = await warnings(scope, { ...optionsForWarnings, side: 'proposed' });
  const none = { overlap: false, unavailable: false };
  function describePosition(duty: Impact['duties'][number]): ReschedulePosition {
    const { row, changed, closeOffer } = duty;
    const person = assignee(row, data.accounts);
    const old = existing.get(row.id) ?? { times: duty.previous, warnings: none };
    const next = proposed.get(row.id) ?? { times: duty.proposed, warnings: none };
    const changesPastService = changesAcceptedHistory({
      impact,
      duty,
      remainingBefore: old.times,
      remainingAfter: next.times,
    });
    return {
      id: row.id,
      name: row.name,
      volunteer: person?.name ?? '',
      status: person && row.status ? row.status : 'revoked',
      before: slotIds(changesPastService || !old.times.length ? duty.previous : old.times),
      after: slotIds(changesPastService || !next.times.length ? duty.proposed : next.times),
      ...(changesPastService && { changesPastService }),
      substitute: Boolean(row.substitute && closeOffer),
      existing: old.warnings,
      proposed: next.warnings,
      blocked:
        changesPastService ||
        (changed &&
          row.status !== 'declined' &&
          (cancelled || !eligible.has(row.id) || !old.times.length || !next.times.length)),
    };
  }
  const positions = impact.affected.map(describePosition);
  // Only existing invitations and replies belong in the read-only group.
  const unchanged = impact.duties
    .filter(
      ({ row }) =>
        !delegatedLeader(actor.rights) ||
        staffingAccess({
          teams: data.teams,
          userId: actor.userId,
          serviceTypeId: edit.serviceTypeId,
          target: row,
        }).led,
    )
    .filter(
      ({ row, changed }) =>
        !changed && (locksSchedule(row) || (!cancelled && row.status === 'declined')),
    )
    .map(describePosition)
    .filter((entry) => entry.status !== 'revoked');
  const token = await digest(
    JSON.stringify([
      scope.churchId,
      identity(actor),
      edit,
      impact.before,
      positions,
      unchanged,
      [...existing],
      [...proposed],
      impact.duties.map(({ row }) => [
        row.id,
        row.userId,
        row.membership,
        row.status,
        row.requestId,
        row.respondedAt,
        row.signupId,
        row.substitute?.id,
      ]),
    ]),
  );
  return {
    data,
    proposed,
    preview: {
      before: impact.before,
      after: impact.after,
      positions,
      unchanged,
      token,
    },
  };
}

function assignmentChange(row: PositionRow, reconfirm: boolean) {
  if (row.status === 'declined') {
    // The old reply remains in the history. The former volunteer cannot see the new draft.
    return {
      userId: null,
      membership: null,
      status: null,
      respondedAt: null,
      requestId: null,
      attendance: null,
      declineReason: null,
      declinedUsers: null,
    };
  }
  if (locksSchedule(row)) {
    const pending = row.status === 'pending' || reconfirm;
    return {
      requestId: crypto.randomUUID(),
      status: pending ? ('pending' as const) : ('accepted' as const),
      respondedAt: pending ? null : row.respondedAt,
    };
  }
  return { status: row.status, requestId: row.requestId };
}

function reconfirmationCoverage(duty: Impact['duties'][number], times: PlanTime[]) {
  const { row, previous, proposed } = duty;
  if (row.status !== 'accepted') {
    return null;
  }
  // A new service in the edited timetable was never part of the original acceptance.
  const retained = previous.filter((slot) =>
    proposed.some((next) => next.kind === 'service' && next.id === slot.id),
  );
  return coverageServices({ draft: { times: retained }, row, times });
}

export async function applyImpact(
  scope: Scope,
  options: {
    edit: PlanEdit;
    impact: Impact;
    order: LeaderOrder;
    review?: Review;
    reconfirm: boolean;
  },
) {
  const { db, churchId, userId } = scope;
  const { edit, impact, order, review, reconfirm } = options;
  const positions = impact.duties.map(({ row }) => row);
  const changes = [...impact.callChanges];
  const notices: Enqueue[] = [];
  const deliveries: (typeof delivery.$inferInsert)[] = [];
  const assignments: (typeof history.$inferSelect)['assignments'] = [];
  for (const duty of impact.affected) {
    const { row, previous, proposed } = duty;
    const next = assignmentChange(row, reconfirm);
    const times = review?.proposed.get(row.id)?.times ?? proposed;
    const change = prepareCoverage({
      draft: { times: edit.times, order },
      row,
      positions,
      coverage: reconfirm ? reconfirmationCoverage(duty, times) : null,
      values: { ...next, automatic: null, signupId: null, substitute: null },
    });
    if (typeof change === 'string') {
      return change;
    }
    changes.push(change);
    if (change.insert) {
      const index = positions.indexOf(row);
      positions[index] = { ...row, ...change.values };
      positions.push(change.insert);
    }
    assignments.push({
      id: row.id,
      name: row.name,
      userId: row.userId,
      status: row.status,
      respondedAt: row.respondedAt?.toISOString() ?? null,
      requestId: row.requestId,
      nextRequestId: next.requestId,
      nextStatus: next.status,
      before: slotIds(previous),
      after: slotIds(times),
    });
    if (!locksSchedule(row) || !next.requestId) {
      continue;
    }
    const person = review && assignee(row, review.data.accounts);
    if (!person) {
      throw new Error('Unreviewed reschedule recipient');
    }
    const { requestId } = next;
    const positionId = change.remaining.id;
    const pending = next.status === 'pending';
    if (pending) {
      deliveries.push({
        id: crypto.randomUUID(),
        churchId,
        positionId,
        requestId,
        reminder: false,
        locale: scope.locale ?? 'en',
        outcome: 'queued',
      });
    }
    notices.push({
      person,
      event: requestId,
      scope: { positions: [{ id: positionId, requestId }] },
      content: {
        kind: pending ? 'reconfirm' : 'rescheduled',
        team: row.name,
        venue: edit.venue,
        duties: times.map((time) => ({
          id: time.id,
          kind: time.kind,
          start: `${dateAtOffset(edit.date, time.dayOffset)} · ${time.time} ${edit.timezone}`,
          minutes: slotMinutes(time),
        })),
      },
    });
  }
  await saveCoverage(scope, changes);
  if (assignments.length) {
    await db.insert(history).values({
      churchId,
      planId: edit.id,
      version: edit.version + 1,
      actorId: userId,
      before: impact.before,
      after: impact.after,
      assignments,
    });
  }
  if (deliveries.length) {
    await db.insert(delivery).values(deliveries);
  }
  await enqueue(scope, notices);
  return null;
}

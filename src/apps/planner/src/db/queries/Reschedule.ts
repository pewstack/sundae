import { and, eq, sql } from 'drizzle-orm';
import type { PlanEdit, PlanTime, ReschedulePosition, RescheduleReview } from '../../contracts';
import type { PlannerRights } from '../../permissions';
import {
  canAssignPosition,
  canSendForPosition,
  delegatedLeader,
  permitsType,
} from '../../permissions';
import { dateAtOffset } from '../../Schedule';
import { dutyTimes, remainingTimes, slotMinutes } from '../../Volunteers';
import {
  plannerDeliveryTable as delivery,
  plannerPositionTable as position,
  plannerRescheduleTable as history,
} from '../index';
import type { plannerPlanTable } from '../index';
import { legacyArrival } from './Calendar';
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

export function scheduleImpact(current: Draft, next: PlanEdit, positions: PositionRow[]) {
  const before = timetable(current);
  const after = timetable(next);
  const duties = positions.map((row) => {
    const rules = { ...row, teamCalls: current.teamCalls };
    const previous = dutyTimes(before.times, rules);
    const proposed = dutyTimes(after.times, rules);
    const changed =
      before.venue !== after.venue ||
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
  return { before, after, duties, affected };
}

type Impact = ReturnType<typeof scheduleImpact>;
type Review = { data: Audience; preview: RescheduleReview };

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
  const result = await scope.db.execute<{ starts: Record<string, number> }>(sql`
    SELECT jsonb_object_agg(slot->>'id', 1000 * extract(epoch FROM
        ((${schedule.date}::date + coalesce((slot->>'dayOffset')::int, 0) + (slot->>'time')::time) AT TIME ZONE ${schedule.timezone}))) AS starts
      FROM jsonb_array_elements(${JSON.stringify(schedule.times)}::jsonb) AS slot`);
  const starts = result.rows[0]?.starts ?? {};
  const proposals = impact.duties.flatMap((duty) => {
    const { row } = duty;
    const person = assignee(row, accounts);
    if (!person || !row.status || row.status === 'declined') {
      return [];
    }
    const { intervals } = remainingTimes({ starts, times: duty[side], now });
    return [
      {
        id: row.id,
        planId: row.planId,
        userId: person.userId,
        teamId: row.teamId,
        timezone: schedule.timezone,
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
        active: duty.intervals.length > 0,
        intervals: duty.intervals,
      },
    ]),
  );
}

function slotIds(times: PlanTime[]) {
  return times.map((slot) => slot.id);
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
    const old = existing.get(row.id);
    const next = proposed.get(row.id);
    return {
      id: row.id,
      name: row.name,
      volunteer: person?.name ?? '',
      status: person && row.status ? row.status : 'revoked',
      before: slotIds(duty.previous),
      after: slotIds(duty.proposed),
      substitute: Boolean(row.substitute && closeOffer),
      existing: old?.warnings ?? none,
      proposed: next?.warnings ?? none,
      blocked:
        changed &&
        row.status !== 'declined' &&
        (cancelled || !eligible.has(row.id) || !old?.active || !next?.active),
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

export async function applyImpact(
  scope: Scope,
  options: {
    edit: PlanEdit;
    impact: Impact;
    review?: Review;
    reconfirm: boolean;
  },
) {
  const { db, churchId, userId } = scope;
  const { edit, impact, review, reconfirm } = options;
  const notices: Enqueue[] = [];
  const deliveries: (typeof delivery.$inferInsert)[] = [];
  const assignments: (typeof history.$inferSelect)['assignments'] = [];
  for (const { row, previous, proposed } of impact.affected) {
    const next = assignmentChange(row, reconfirm);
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
      after: slotIds(proposed),
    });
    // oxlint-disable-next-line no-await-in-loop -- Update each locked seat with its own reply identity.
    await db
      .update(position)
      .set({ ...next, automatic: null, signupId: null, substitute: null })
      .where(and(eq(position.churchId, churchId), eq(position.id, row.id)));
    if (!locksSchedule(row) || !next.requestId) {
      continue;
    }
    const person = review && assignee(row, review.data.accounts);
    if (!person) {
      throw new Error('Unreviewed reschedule recipient');
    }
    const { requestId } = next;
    const pending = next.status === 'pending';
    if (pending) {
      deliveries.push({
        id: crypto.randomUUID(),
        churchId,
        positionId: row.id,
        requestId,
        reminder: false,
        locale: scope.locale ?? 'en',
        outcome: 'queued',
      });
    }
    notices.push({
      person,
      event: requestId,
      scope: { positions: [{ id: row.id, requestId }] },
      content: {
        kind: pending ? 'reconfirm' : 'rescheduled',
        team: row.name,
        venue: edit.venue,
        duties: proposed.map((time) => ({
          id: time.id,
          kind: time.kind,
          start: `${dateAtOffset(edit.date, time.dayOffset)} · ${time.time} ${edit.timezone}`,
          minutes: slotMinutes(time),
        })),
      },
    });
  }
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
}

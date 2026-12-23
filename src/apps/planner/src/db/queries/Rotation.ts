import { and, between, eq, inArray, sql } from 'drizzle-orm';
import type { BatchReview, PlannerResult, Rotation } from '../../contracts';
import { periodLength } from '../../MultiWeek';
import { maxDayOffset } from '../../Schedule';
import { overlaps, positionGroup, remainingDuty, unavailableDuring } from '../../Volunteers';
import {
  plannerPlanTable as plan,
  plannerPositionTable as position,
  plannerUnavailableTable as unavailable,
} from '../index';
import { digest } from './Digest';
import { scheduleStarts } from './ReadSchedule';
import type { ChurchScope } from './Volunteers';
import { assignee, roster } from './Volunteers';

type Scope = ChurchScope & { coordinatorId: string; fingerprint?: string };
type Accounts = Awaited<ReturnType<typeof roster>>;

async function candidates(scope: Scope, input: Rotation) {
  const { db, churchId } = scope;
  const records = await db
    .select({
      id: plan.id,
      version: plan.version,
      date: plan.date,
      times: plan.times,
      starts: scheduleStarts,
      timezone: plan.timezone,
    })
    .from(plan)
    .where(
      and(
        eq(plan.churchId, churchId),
        eq(plan.serviceTypeId, input.serviceTypeId),
        eq(plan.archived, false),
        eq(plan.cancelled, false),
        between(plan.date, input.from, input.to),
      ),
    )
    .orderBy(plan.id)
    .for('update');
  const rows = await db
    .select()
    .from(position)
    .where(
      and(
        eq(position.churchId, churchId),
        inArray(
          position.planId,
          records.map((row) => row.id),
        ),
        eq(position.name, input.name),
      ),
    );
  const group = positionGroup(input.group);
  const byPlan = Map.groupBy(
    rows.filter((row) => positionGroup(row.group) === group),
    (row) => row.planId,
  );
  const now = Date.now();
  return records
    .flatMap((record) => {
      const matching = (byPlan.get(record.id) ?? []).filter((row) =>
        row.serviceId
          ? record.times.some((slot) => slot.id === row.serviceId && slot.time === input.time)
          : input.time === null,
      );
      const [first] = matching;
      if (!first) {
        return [];
      }
      const { intervals } = remainingDuty({ ...record, serviceId: first.serviceId, now });
      if (!intervals.length) {
        return [];
      }
      return [{ ...record, intervals, slot: matching.length === 1 ? first : undefined }];
    })
    .toSorted((a, b) => a.date.localeCompare(b.date))
    .filter((_, index) => index % input.every === 0);
}

async function constraints(scope: Scope, input: Rotation, accounts: Accounts) {
  const { db, churchId } = scope;
  const margin = 2 * maxDayOffset + 3;
  const bookings = await db
    .select({
      slot: position,
      times: plan.times,
      starts: scheduleStarts,
    })
    .from(position)
    .innerJoin(plan, and(eq(position.churchId, plan.churchId), eq(position.planId, plan.id)))
    .where(
      and(
        eq(plan.churchId, churchId),
        eq(plan.archived, false),
        eq(plan.cancelled, false),
        sql`${plan.date} BETWEEN ${input.from}::date - ${margin}::int AND ${input.to}::date + ${margin}::int`,
        inArray(position.userId, input.users),
        inArray(position.status, ['assigned', 'pending', 'accepted']),
      ),
    );
  const now = Date.now();
  const busy = bookings.flatMap((row) => {
    const user = assignee(row.slot, accounts);
    return user
      ? [
          {
            userId: user.userId,
            planId: row.slot.planId,
            intervals: remainingDuty({ ...row, serviceId: row.slot.serviceId, now }).intervals,
          },
        ]
      : [];
  });
  const dates = await db
    .select()
    .from(unavailable)
    .where(and(eq(unavailable.churchId, churchId), inArray(unavailable.userId, input.users)));
  return { busy, dates: Map.groupBy(dates, (row) => row.userId) };
}

type Proposal = {
  userId: string;
  membership: string;
  date: string;
  planId: string;
  positionId: string;
  timezone: string;
  intervals: ReturnType<typeof remainingDuty>['intervals'];
};

async function reviewRotation(scope: Scope, input: Rotation, accounts: Accounts) {
  const rows = await candidates(scope, input);
  const changes: Proposal[] = [];
  const dates: BatchReview['dates'] = [];
  for (const [index, row] of rows.entries()) {
    const { slot, date, id, timezone } = row;
    const user = accounts.get(input.users[index % input.users.length] ?? '');
    if (!slot || slot.status || slot.userId || !user) {
      dates.push({ date, skip: slot ? 'occupied' : 'ambiguous' });
      continue;
    }
    changes.push({
      planId: id,
      date,
      timezone,
      userId: user.userId,
      membership: user.membership,
      positionId: slot.id,
      intervals: row.intervals,
    });
  }
  const existing = await constraints(scope, input, accounts);
  const all = Map.groupBy([...existing.busy, ...changes], (row) => row.userId);
  for (const change of changes) {
    const { userId, date, timezone, intervals } = change;
    const warnings = {
      overlap: (all.get(userId) ?? []).some((other) => other !== change && overlaps(other, change)),
      unavailable: unavailableDuring({
        timezone,
        intervals,
        dates: existing.dates.get(userId)?.map((day) => day.date) ?? [],
      }),
    };
    dates.push({ date, userId, warnings });
  }
  dates.sort((a, b) => a.date.localeCompare(b.date));
  const versions = rows.map((row) => [row.id, row.version]);
  const fingerprint = await digest(
    JSON.stringify([scope.churchId, input, versions, changes, dates]),
  );
  const { serviceTypeId, name, group, time } = input;
  return { changes, review: { fingerprint, dates, role: { serviceTypeId, name, group, time } } };
}

export async function rotate(scope: Scope, input: Rotation): Promise<BatchReview | PlannerResult> {
  if (periodLength(input) < 1 || periodLength(input) > 366) {
    return 'invalid_range';
  }
  const { churchId, db, coordinatorId } = scope;
  const accounts = await roster(scope, [coordinatorId, ...input.users]);
  if (
    !accounts.get(coordinatorId)?.coordinator ||
    input.users.some((userId) => !accounts.has(userId))
  ) {
    return 'unavailable';
  }
  const { changes, review } = await reviewRotation(scope, input, accounts);
  if (scope.fingerprint === undefined) {
    return review;
  }
  if (!changes.length || scope.fingerprint !== review.fingerprint) {
    return 'conflict';
  }
  // The plan locks above are shared with requests, replies and edits.
  for (const userId of input.users) {
    const slots = changes.filter((change) => change.userId === userId);
    if (slots.length) {
      // oxlint-disable-next-line no-await-in-loop -- One grouped update per volunteer on the same connection.
      await db
        .update(position)
        .set({ userId, membership: slots[0]?.membership, status: 'assigned' })
        .where(
          and(
            eq(position.churchId, churchId),
            inArray(
              position.id,
              slots.map((row) => row.positionId),
            ),
          ),
        );
    }
  }
  await db
    .update(plan)
    .set({ version: sql`${plan.version} + 1` })
    .where(
      and(
        eq(plan.churchId, churchId),
        inArray(
          plan.id,
          changes.map((row) => row.planId),
        ),
      ),
    );
  return 'ok';
}

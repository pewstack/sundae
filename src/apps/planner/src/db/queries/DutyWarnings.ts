import { and, eq, inArray, ne, sql } from 'drizzle-orm';
import type { Period } from '../../contracts';
import { maxDayOffset } from '../../Schedule';
import { overlaps, remainingDuty, unavailableDuring } from '../../Volunteers';
import {
  plannerPlanTable as plan,
  plannerPositionTable as position,
  plannerUnavailableTable as unavailable,
} from '../index';
import { scheduleStarts } from './ReadSchedule';
import type { ChurchScope, roster } from './Volunteers';
import { assignee } from './Volunteers';

type ProposedDuty = {
  userId: string;
  planId: string;
  timezone: string;
  intervals: ReturnType<typeof remainingDuty>['intervals'];
};

/**
 * Loads conflicts once for a position's candidates or a set of proposed rotations.
 * @param scope Church and current transaction.
 * @param options Eligible members, date range and any concurrent proposals to compare.
 * @returns A warning lookup for a prospective duty.
 */
export async function dutyWarnings(
  scope: ChurchScope,
  options: Period & {
    accounts: Awaited<ReturnType<typeof roster>>;
    users?: string[];
    omitPositionId?: string;
    proposals?: ProposedDuty[];
    now: number;
  },
) {
  const { db, churchId } = scope;
  const { accounts, from, to, users, omitPositionId, proposals = [], now } = options;
  // Either plan can have duties before or after its service date.
  const margin = 2 * maxDayOffset + 3;
  const bookings = await db
    .select({
      userId: position.userId,
      membership: position.membership,
      planId: position.planId,
      serviceId: position.serviceId,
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
        sql`${plan.date} BETWEEN ${from}::date - ${margin}::int AND ${to}::date + ${margin}::int`,
        omitPositionId ? ne(position.id, omitPositionId) : undefined,
        users ? inArray(position.userId, users) : undefined,
        inArray(position.status, ['assigned', 'pending', 'accepted']),
      ),
    );
  const busy = bookings.flatMap((row) => {
    const user = assignee(row, accounts);
    if (!user) {
      return [];
    }
    const { intervals } = remainingDuty({ ...row, now });
    return [{ userId: user.userId, planId: row.planId, intervals }];
  });
  const dates = await db
    .select({ userId: unavailable.userId, date: unavailable.date })
    .from(unavailable)
    .where(
      and(
        eq(unavailable.churchId, churchId),
        users ? inArray(unavailable.userId, users) : undefined,
        sql`${unavailable.date} BETWEEN ${from}::date - ${maxDayOffset}::int AND ${to}::date + ${maxDayOffset + 2}::int`,
      ),
    );
  const byUser = Map.groupBy([...busy, ...proposals], (row) => row.userId);
  const days = Map.groupBy(dates, (row) => row.userId);
  return (duty: ProposedDuty) => ({
    overlap: (byUser.get(duty.userId) ?? []).some(
      (other) => other !== duty && overlaps(other, duty),
    ),
    unavailable: unavailableDuring({
      timezone: duty.timezone,
      intervals: duty.intervals,
      dates: days.get(duty.userId)?.map((day) => day.date) ?? [],
    }),
  });
}

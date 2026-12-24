import { and, eq, inArray, isNotNull, ne, notInArray, sql } from 'drizzle-orm';
import { maxDayOffset } from '../../Schedule';
import type { remainingDuty } from '../../Volunteers';
import { overlaps, slotMinutes, unavailableDuring } from '../../Volunteers';
import {
  plannerPlanTable as plan,
  plannerPositionTable as position,
  plannerUnavailableTable as unavailable,
} from '../index';
import type { ChurchScope, roster } from './Volunteers';
import { assignee } from './Volunteers';

// Resolve each local start before adding elapsed minutes, including across clock changes.
const scheduleSlots = sql`
  SELECT starts_at, starts_at + make_interval(mins => coalesce((slot->>'minutes')::int,
    CASE WHEN slot->>'kind' = 'arrival' THEN ${slotMinutes({ kind: 'arrival' })}::int
         ELSE ${slotMinutes({ kind: 'service' })}::int END)) AS ends_at,
    CASE WHEN slot->>'kind' <> 'service' THEN slot->>'id' END AS shared_id,
    CASE WHEN slot->>'kind' = 'service' THEN slot->>'id' END AS service_id
  FROM jsonb_array_elements(${plan.times}) slot
  CROSS JOIN LATERAL (
    SELECT (${plan.date} + (slot->>'dayOffset')::int + (slot->>'time')::time)
      AT TIME ZONE ${plan.timezone} AS starts_at
  ) clock`;

export const positionSlots = sql`${scheduleSlots}
  WHERE ${position.serviceId} IS NULL OR slot->>'kind' <> 'service' OR slot->>'id' = ${position.serviceId}`;

type ProposedDuty = {
  userId: string;
  planId: string;
  timezone: string;
  intervals: ReturnType<typeof remainingDuty>['intervals'];
};

/**
 * Loads conflicts once for candidates, rotations or a page of personal duties.
 * @param scope Church and current transaction.
 * @param options Eligible members, active intervals and any concurrent proposals to compare.
 * @returns A warning lookup for a prospective duty.
 */
export async function dutyWarnings(
  scope: ChurchScope,
  options: {
    accounts: Awaited<ReturnType<typeof roster>>;
    users?: string[];
    omitPositionId?: string;
    intervals?: ProposedDuty['intervals'];
    proposals?: ProposedDuty[];
    personal?: {
      membership: string;
      ids: string[];
      dates: { userId: string; date: string }[];
    };
    now: number;
  },
) {
  const { db, churchId } = scope;
  const { accounts, users, omitPositionId, proposals = [], personal, now } = options;
  const intervals = options.intervals ?? proposals.flatMap((duty) => duty.intervals);
  // Match actual instants, including rehearsals on a different local date. A
  // multirange preserves gaps between duties without repeating the plan per position.
  const ranges = intervals.map(
    ({ start, end }) => `[${new Date(start).toISOString()},${new Date(end).toISOString()})`,
  );
  if (!ranges.length) {
    return () => ({ overlap: false, unavailable: false });
  }
  const from = new Date(Math.min(...intervals.map((slot) => slot.start)))
    .toISOString()
    .slice(0, 10);
  const to = new Date(Math.max(...intervals.map((slot) => slot.end))).toISOString().slice(0, 10);
  const margin = maxDayOffset + 2;
  const booked = await db.execute<{
    planId: string;
    slots: (ProposedDuty['intervals'][number] & { serviceId: string | null })[];
    assignments: Pick<typeof position.$inferSelect, 'userId' | 'membership' | 'serviceId'>[];
  }>(sql`
    SELECT ${plan.id} AS "planId", duties.slots, people.assignments
    FROM ${plan}
    CROSS JOIN LATERAL (
      SELECT jsonb_agg(jsonb_build_object(
        'serviceId', service_id, 'sharedSlotId', shared_id,
        'start', extract(epoch FROM starts_at) * 1000, 'end', extract(epoch FROM ends_at) * 1000
      )) AS slots
      FROM (${scheduleSlots}) duty
      WHERE ends_at > ${new Date(now).toISOString()}::timestamptz
        AND tstzrange(starts_at, ends_at, '[)') && ${`{${ranges.join(',')}}`}::tstzmultirange
      HAVING count(*) > 0
    ) duties
    CROSS JOIN LATERAL (
      SELECT jsonb_agg(jsonb_build_object(
        'userId', ${position.userId}, 'membership', ${position.membership}, 'serviceId', ${position.serviceId}
      )) AS assignments
      FROM ${position}
      WHERE ${and(
        eq(position.churchId, plan.churchId),
        eq(position.planId, plan.id),
        omitPositionId ? ne(position.id, omitPositionId) : undefined,
        users ? inArray(position.userId, users) : undefined,
        // The visible page is already in proposals. Unsent assignments stay private.
        personal
          ? and(
              eq(position.membership, personal.membership),
              isNotNull(position.requestId),
              notInArray(position.id, personal.ids),
              inArray(position.status, ['pending', 'accepted']),
            )
          : inArray(position.status, ['assigned', 'pending', 'accepted']),
      )}
      HAVING count(*) > 0
    ) people
    WHERE ${plan.churchId} = ${churchId} AND NOT ${plan.archived} AND NOT ${plan.cancelled}
      AND ${plan.date} BETWEEN ${from}::date - ${margin}::int AND ${to}::date + ${margin}::int
  `);
  const busy = booked.rows.flatMap(({ planId, slots, assignments }) =>
    assignments.flatMap((row) => {
      const user = assignee(row, accounts);
      if (!user) {
        return [];
      }
      const relevant = slots.filter(
        (slot) => !row.serviceId || !slot.serviceId || slot.serviceId === row.serviceId,
      );
      return [{ userId: user.userId, planId, intervals: relevant }];
    }),
  );
  const dates =
    personal?.dates ??
    (await db
      .select({ userId: unavailable.userId, date: unavailable.date })
      .from(unavailable)
      .where(
        and(
          eq(unavailable.churchId, churchId),
          users ? inArray(unavailable.userId, users) : undefined,
          sql`${unavailable.date} BETWEEN ${from}::date - 1 AND ${to}::date + 1`,
        ),
      ));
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

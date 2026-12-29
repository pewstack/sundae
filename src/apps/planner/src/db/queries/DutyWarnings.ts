import { and, eq, inArray, isNotNull, ne, notInArray, sql } from 'drizzle-orm';
import type { Proposal as ProposedDuty } from '../../Availability';
import type { Warnings } from '../../contracts';
import { maxDayOffset } from '../../Schedule';
import { appliesToService, attendsCall, overlaps, unavailableDuring } from '../../Volunteers';
import {
  plannerPlanTable as plan,
  plannerPositionTable as position,
  plannerUnavailableTable as unavailable,
} from '../index';
import type { SchedulingCalendar } from './PreferenceWarnings';
import { preferenceLookup } from './PreferenceWarnings';
import { scheduleSlots } from './Slots';
import type { ChurchScope, roster } from './Volunteers';
import { assignee } from './Volunteers';

/**
 * Loads conflicts once for candidates, rotations or a page of personal duties.
 * @param scope - Church and current transaction.
 * @param options - Eligible members, active intervals and any concurrent proposals to compare.
 * @returns A warning lookup for a prospective duty.
 */
export async function dutyWarnings(
  scope: ChurchScope,
  options: {
    accounts: Awaited<ReturnType<typeof roster>>;
    users?: string[];
    calendar?: SchedulingCalendar;
    omitPositionId?: string;
    omitPlanId?: string;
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
    return (): Warnings => ({ overlap: false, unavailable: false });
  }
  const from = new Date(Math.min(...intervals.map((slot) => slot.start)))
    .toISOString()
    .slice(0, 10);
  const to = new Date(Math.max(...intervals.map((slot) => slot.end))).toISOString().slice(0, 10);
  const margin = maxDayOffset + 2;
  const booked = await db.execute<{
    planId: string;
    teamCalls: (typeof plan.$inferSelect)['teamCalls'];
    slots: (ProposedDuty['intervals'][number] & { serviceId: string | null; optIn?: boolean })[];
    assignments: Pick<
      typeof position.$inferSelect,
      'userId' | 'membership' | 'serviceId' | 'serviceIds' | 'teamId' | 'calls' | 'attendance'
    >[];
  }>(sql`
    SELECT ${plan.id} AS "planId", ${plan.teamCalls} AS "teamCalls", duties.slots, people.assignments
    FROM ${plan}
    CROSS JOIN LATERAL (
      SELECT jsonb_agg(jsonb_build_object(
        'serviceId', service_id, 'optIn', opt_in, 'sharedSlotId', shared_id,
        'start', extract(epoch FROM starts_at) * 1000, 'end', extract(epoch FROM ends_at) * 1000
      )) AS slots
      FROM (${scheduleSlots}) duty
      WHERE ends_at > ${new Date(now).toISOString()}::timestamptz
        AND tstzrange(starts_at, ends_at, '[)') && ${`{${ranges.join(',')}}`}::tstzmultirange
      HAVING count(*) > 0
    ) duties
    CROSS JOIN LATERAL (
      SELECT jsonb_agg(jsonb_build_object(
        'userId', ${position.userId}, 'membership', ${position.membership}, 'serviceId', ${position.serviceId},
        'serviceIds', ${position.serviceIds}, 'teamId', ${position.teamId},
        'calls', ${position.calls}, 'attendance', ${position.attendance}
      )) AS assignments
      FROM ${position}
      WHERE ${and(
        eq(position.churchId, plan.churchId),
        eq(position.planId, plan.id),
        omitPositionId ? ne(position.id, omitPositionId) : undefined,
        options.omitPlanId ? ne(position.planId, options.omitPlanId) : undefined,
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
  const busy = booked.rows.flatMap(({ planId, teamCalls, slots, assignments }) =>
    assignments.flatMap((row) => {
      const user = assignee(row, accounts);
      if (!user) {
        return [];
      }
      const relevant = slots.filter((slot) =>
        slot.serviceId
          ? appliesToService(row, slot.serviceId)
          : attendsCall({ ...row, teamCalls }, { id: slot.sharedSlotId ?? '', optIn: slot.optIn }),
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
  const preferences = await preferenceLookup(scope, {
    accounts,
    users: users ?? [...accounts.keys()],
    intervals,
    proposals,
    omitPositionId,
    omitPlanId: options.omitPlanId,
    personal: !!personal,
    calendar: options.calendar,
    now,
  });
  const byUser = Map.groupBy([...busy, ...proposals], (row) => row.userId);
  const days = Map.groupBy(dates, (row) => row.userId);
  return (duty: ProposedDuty) =>
    preferences(duty, {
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

import type { Database } from '@sundae/libs/db';
import type { SQL } from 'drizzle-orm';
import { and, eq, inArray, sql } from 'drizzle-orm';
import type { OpeningPage, OpeningsView, PositionWarnings } from '../../contracts';
import { delegatedLeader } from '../../permissions';
import { maxDayOffset, slotClock } from '../../Schedule';
import { openingsViewSchema } from '../../validations/View';
import { remainingDuty } from '../../Volunteers';
import {
  plannerPlanTable as plan,
  plannerPositionTable as position,
  plannerServiceTypeTable as service,
  plannerUnavailableTable as unavailable,
} from '../index';
import { planFilter } from './Access';
import { ministries } from './Ministries';
import { pageSize } from './PlanIndex';
import { preferenceLookup } from './PreferenceWarnings';
import { positionDetails, scheduleStarts } from './ReadSchedule';
import { positionSlots as slots } from './Slots';
import type { ChurchScope } from './Volunteers';
import { assignee, roster } from './Volunteers';

const active = and(eq(plan.archived, false), eq(plan.cancelled, false));
const positionOnPlan = and(eq(position.churchId, plan.churchId), eq(position.planId, plan.id));

async function initialMonth(scope: ChurchScope, options: { today: string; opening: SQL }) {
  const { today, opening } = options;
  // The date index bounds the scan, but only a real remaining duty can set the month.
  const [first] = await scope.db
    .select({ date: plan.date })
    .from(plan)
    .where(
      and(
        eq(plan.churchId, scope.churchId),
        active,
        sql`${plan.date} >= ${today}::date - ${maxDayOffset + 2}::int`,
        sql`EXISTS (SELECT FROM ${position} WHERE ${positionOnPlan} AND ${opening})`,
      ),
    )
    .orderBy(plan.date, plan.id)
    .limit(1);
  return (first?.date ?? today).slice(0, 7);
}

async function openingWarnings(
  scope: ChurchScope,
  options: { ids: string[]; dates: SQL; now: string },
) {
  const { ids, dates, now } = options;
  if (!ids.length) {
    return new Map<string, PositionWarnings>();
  }
  // Anchor each search to the actual interval, not the displayed month. One
  // other plan's offset, a day of elapsed time and its UTC offset can intervene.
  const margin = maxDayOffset + 2;
  const result = await scope.db.execute<PositionWarnings>(sql`
    WITH wanted AS MATERIALIZED (
      SELECT ${position.id}, ${position.planId}, ${position.userId}, ${position.membership},
        ${plan.churchId}, ${plan.timezone}, duty.*
      FROM ${position} JOIN ${plan} ON ${positionOnPlan}
      CROSS JOIN LATERAL (${slots}) duty
      WHERE ${position.churchId} = ${scope.churchId} AND ${active} AND ${dates}
        AND ${inArray(position.id, ids)}
        AND duty.ends_at > ${now}::timestamptz
    )
    SELECT w.id, bool_or(EXISTS (
      SELECT FROM ${position} JOIN ${plan} ON ${positionOnPlan}
      CROSS JOIN LATERAL (${slots}) other
      WHERE ${position.churchId} = w.church_id AND ${position.userId} = w.user_id
        AND ${position.membership} = w.membership AND ${position.id} <> w.id
        AND ${position.status} IN ('assigned', 'pending', 'accepted')
        AND ${active}
        AND ${plan.date} BETWEEN (w.starts_at AT TIME ZONE 'UTC')::date - ${margin}::int
                            AND (w.ends_at AT TIME ZONE 'UTC')::date + ${margin}::int
        AND other.ends_at > ${now}::timestamptz
        AND other.starts_at < w.ends_at AND w.starts_at < other.ends_at
        AND (${position.planId} <> w.plan_id OR w.shared_id IS NULL OR other.shared_id IS DISTINCT FROM w.shared_id)
    )) AS overlap, bool_or(EXISTS (
      SELECT FROM ${unavailable}
      WHERE ${unavailable.churchId} = w.church_id AND ${unavailable.userId} = w.user_id
        AND ${unavailable.date} BETWEEN (w.starts_at AT TIME ZONE w.timezone)::date
          AND ((w.ends_at - interval '1 millisecond') AT TIME ZONE w.timezone)::date
    )) AS unavailable
    FROM wanted w GROUP BY w.id
  `);
  return new Map(result.rows.map((row) => [row.id, row]));
}

export async function readOpenings(options: {
  db: Database;
  churchId: string;
  userId: string;
  view?: OpeningsView;
}): Promise<OpeningPage | null> {
  const view = openingsViewSchema.safeParse(options.view ?? { page: 0 });
  if (!view.success) {
    return null;
  }
  const { churchId, userId } = options;
  const { page } = view.data;
  return await options.db.transaction(
    async (db) => {
      const scope = { db, churchId };
      const accounts = await roster(scope);
      const rights = accounts.get(userId)?.rights;
      if (!rights?.canViewTeam) {
        return null;
      }
      const now = new Date().toISOString();
      const memberships = Object.fromEntries(
        [...accounts].map(([id, account]) => [id, account.membership]),
      );
      // An accepted position reopens when its original membership is revoked.
      const teams = delegatedLeader(rights) ? await ministries({ ...scope, accounts }) : undefined;
      const led =
        teams &&
        [...teams.values()].filter((team) =>
          team.members.some((person) => person.userId === userId && person.active && person.leader),
        );
      const allowed =
        led &&
        sql`EXISTS (SELECT FROM jsonb_to_recordset(${JSON.stringify(led.map((team) => ({ id: team.id, types: team.serviceTypeIds })))}::jsonb) permitted(id text,types jsonb)
        WHERE permitted.id = ${position.teamId} AND permitted.types ? ${plan.serviceTypeId})`;
      const opening = sql`${planFilter(plan, rights) ?? sql`true`} AND ${allowed ?? sql`true`} AND
        (${position.status} = 'accepted' AND
          ${position.membership} = ${JSON.stringify(memberships)}::jsonb ->> ${position.userId}) IS NOT TRUE
        AND EXISTS (SELECT FROM (${slots}) duty WHERE duty.ends_at > ${now}::timestamptz)`;
      const month =
        view.data.month ?? (await initialMonth(scope, { today: now.slice(0, 10), opening }));
      const first = `${month}-01`;
      const dates = sql`${plan.date} >= ${first}::date AND ${plan.date} < (${first}::date + interval '1 month')::date`;
      const matches = await db
        .select({
          position,
          date: plan.date,
          timezone: plan.timezone,
          service: service.name,
          times: plan.times,
          starts: scheduleStarts,
          teamCalls: plan.teamCalls,
        })
        .from(plan)
        .innerJoin(position, positionOnPlan)
        .innerJoin(
          service,
          and(eq(service.churchId, plan.churchId), eq(service.id, plan.serviceTypeId)),
        )
        .where(and(eq(plan.churchId, churchId), active, dates, opening))
        .orderBy(plan.date, plan.id, position.createdAt, position.id)
        .limit(pageSize + 1)
        .offset(pageSize * page);
      const visible = matches.slice(0, pageSize);
      const ids = visible.flatMap(({ position: row }) =>
        assignee(row, accounts) && row.status !== 'declined' ? [row.id] : [],
      );
      const warnings = await openingWarnings(scope, { ids, dates, now });
      const duties = visible.map((record) => {
        const row = record.position;
        const user = assignee(row, accounts);
        const duty = remainingDuty({ ...record, ...row, now: Date.parse(now) });
        return { record, duty, user };
      });
      const preferences = await preferenceLookup(scope, {
        accounts,
        users: [...new Set(duties.flatMap(({ user }) => (user ? [user.userId] : [])))],
        intervals: duties.flatMap(({ duty }) => duty.intervals),
        now: Date.parse(now),
      });
      const rows = duties.map(
        ({ record: { position: row, date, service: name, timezone }, duty, user }) => {
          const flags = warnings.get(row.id);
          return {
            planId: row.planId,
            date,
            service: name,
            position: {
              ...positionDetails(row, user),
              ...(flags && user
                ? preferences(
                    {
                      userId: user.userId,
                      planId: row.planId,
                      teamId: row.teamId,
                      intervals: duty.intervals,
                      timezone,
                    },
                    flags,
                  )
                : { overlap: false, unavailable: false }),
            },
            calls: duty.times
              .filter((slot) => slot.kind !== 'service')
              .map(({ time, dayOffset, kind }) => ({ time, dayOffset, kind })),
            time: duty.times
              .filter((time) => time.kind === 'service')
              .map((time) => slotClock(time, date))
              .join(' · '),
          };
        },
      );
      return { month, page, rows, hasNext: matches.length > pageSize };
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  );
}

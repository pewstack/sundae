import type { Database } from '@sundae/libs/db';
import type { SQL } from 'drizzle-orm';
import { and, eq, inArray, sql } from 'drizzle-orm';
import type { OpeningPage, OpeningsView, PositionWarnings } from '../../contracts';
import { maxDayOffset } from '../../Schedule';
import { openingsViewSchema } from '../../validations/View';
import { dutyTimes, slotMinutes } from '../../Volunteers';
import {
  plannerPlanTable as plan,
  plannerPositionTable as position,
  plannerServiceTypeTable as service,
  plannerUnavailableTable as unavailable,
} from '../index';
import { pageSize } from './PlanIndex';
import { positionDetails } from './ReadSchedule';
import type { ChurchScope } from './Volunteers';
import { assignee, roster } from './Volunteers';

const active = and(eq(plan.archived, false), eq(plan.cancelled, false));
const positionOnPlan = and(eq(position.churchId, plan.churchId), eq(position.planId, plan.id));

// Resolve each local start before adding elapsed minutes, including across clock changes.
const slots = sql`
  SELECT starts_at, starts_at + make_interval(mins => coalesce((slot->>'minutes')::int,
    CASE WHEN slot->>'kind' = 'arrival' THEN ${slotMinutes({ kind: 'arrival' })}::int
         ELSE ${slotMinutes({ kind: 'service' })}::int END)) AS ends_at,
    CASE WHEN slot->>'kind' <> 'service' THEN slot->>'id' END AS shared_id
  FROM jsonb_array_elements(${plan.times}) slot
  CROSS JOIN LATERAL (
    SELECT (${plan.date} + (slot->>'dayOffset')::int + (slot->>'time')::time)
      AT TIME ZONE ${plan.timezone} AS starts_at
  ) clock
  WHERE ${position.serviceId} IS NULL OR slot->>'kind' <> 'service' OR slot->>'id' = ${position.serviceId}`;

async function initialMonth(scope: ChurchScope, options: { today: string; opening: SQL }) {
  const { today, opening } = options;
  // Seek the next service on the date index. Only earlier dates need a position
  // lookup to retain an ongoing duty or a rehearsal after the service.
  const [first] = await scope.db
    .select({ date: plan.date })
    .from(plan)
    .where(
      and(
        eq(plan.churchId, scope.churchId),
        active,
        sql`${plan.date} >= ${today}::date - ${maxDayOffset + 2}::int`,
        sql`(${plan.date} > ${today}::date + 1 OR EXISTS (
          SELECT FROM ${position} WHERE ${positionOnPlan} AND ${opening}
        ))`,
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
      if (!accounts.get(userId)?.coordinator) {
        return null;
      }
      const now = new Date().toISOString();
      const memberships = Object.fromEntries(
        [...accounts].map(([id, account]) => [id, account.membership]),
      );
      // An accepted position reopens when its original membership is revoked.
      const opening = sql`
        (${position.status} = 'accepted' AND
          ${position.membership} = ${JSON.stringify(memberships)}::jsonb ->> ${position.userId}) IS NOT TRUE
        AND EXISTS (SELECT FROM (${slots}) duty WHERE duty.ends_at > ${now}::timestamptz)`;
      const month =
        view.data.month ?? (await initialMonth(scope, { today: now.slice(0, 10), opening }));
      const first = `${month}-01`;
      const dates = sql`${plan.date} >= ${first}::date AND ${plan.date} < (${first}::date + interval '1 month')::date`;
      const matches = await db
        .select({ position, date: plan.date, service: service.name, times: plan.times })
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
      const rows = visible.map(({ position: row, date, service: name, times }) => ({
        planId: row.planId,
        date,
        service: name,
        position: {
          ...positionDetails(row, assignee(row, accounts)),
          overlap: warnings.get(row.id)?.overlap ?? false,
          unavailable: warnings.get(row.id)?.unavailable ?? false,
        },
        time: dutyTimes(times, row.serviceId)
          .filter((time) => time.kind === 'service')
          .map((time) => time.time)
          .join(' · '),
      }));
      return { month, page, rows, hasNext: matches.length > pageSize };
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  );
}

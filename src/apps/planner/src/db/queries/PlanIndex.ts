import { and, asc, desc, eq, not, or, sql } from 'drizzle-orm';
import type {
  AdjacentPlan,
  AgendaEntry,
  Plan,
  PlanCalendar,
  PlannerView,
  PlanSummary,
  PlanTime,
} from '../../contracts';
import { planDateOrder, servicesLayout } from '../../contracts';
import { roleCoverage } from '../../MultiWeek';
import { delegatedLeader } from '../../permissions';
import type { PlannerRights } from '../../permissions';
import { dateAtOffset, localDate, maxDayOffset, slotClock } from '../../Schedule';
import { plannerPlanTable as plan } from '../index';
import { planFilter } from './Access';
import { ministries, staffingAccess } from './Ministries';
import { serviceStaffing } from './ServiceStaffing';
import { scheduleSlots } from './Slots';
import type { ChurchScope } from './Volunteers';
import { roster, assignee, leaderAccounts, positionsFor, staffingRole } from './Volunteers';

export const pageSize = 20;
type IndexScope = ChurchScope & {
  view: PlannerView;
  rights: PlannerRights;
  nextId?: string;
  timezone: string;
  names: Map<string, string>;
  coordinatorId?: string;
};

function scheduleDates() {
  // Both the stored date and the offsets are wall dates in the plan's zone.
  return {
    slots: sql`jsonb_array_elements(${plan.times}) AS slot`,
    localDay: sql`(${plan.date} + coalesce((slot->>'dayOffset')::int, 0))`,
  };
}

export function dateFilter(tab: PlannerView['tab']) {
  if (tab === 'archived') {
    return eq(plan.archived, true);
  }
  const today = sql`(CURRENT_TIMESTAMP AT TIME ZONE ${plan.timezone})::date`;
  const { slots, localDay } = scheduleDates();
  // Only resolve recent starts. A 24-hour service can span two midnights
  // when the intervening local day is shortened by a clock change.
  const upcoming = sql`(
    SELECT CASE
      WHEN max(${localDay}) >= ${today} THEN true
      WHEN ${plan.cancelled} OR max(${localDay}) < ${today} - 2 THEN false
      ELSE EXISTS (SELECT FROM (${scheduleSlots}) scheduled
        WHERE scheduled.kind = 'service' AND scheduled.ends_at > CURRENT_TIMESTAMP)
    END FROM ${slots} WHERE slot->>'kind' = 'service'
  )`;
  return and(eq(plan.archived, false), tab === 'past' ? not(upcoming) : upcoming);
}

// Pair the plan date with its first local start, even when another service precedes it.
export const firstService = sql<string>`jsonb_path_query_first(${plan.times},
    '$[*] ? (@.kind == "service" && (!exists(@.dayOffset) || @.dayOffset == 0)).time') #>> '{}'`;

function chronology(direction: typeof asc) {
  return sql`${direction(plan.date)}, ${direction(firstService)}, ${direction(plan.id)}`;
}

function listOrder({ view, nextId }: IndexScope) {
  const order = chronology(planDateOrder(view) === 'asc' ? asc : desc);
  return nextId ? sql`(${plan.id} = ${nextId}) DESC, ${order}` : order;
}

function matchingPlans({ churchId, view, rights }: IndexScope) {
  return and(
    eq(plan.churchId, churchId),
    planFilter(rights),
    dateFilter(view.tab),
    rights.canViewArchives ? undefined : eq(plan.archived, false),
    view.serviceTypeId ? eq(plan.serviceTypeId, view.serviceTypeId) : undefined,
    view.search
      ? or(
          sql`strpos(lower(${plan.title}), lower(${view.search})) > 0`,
          sql`strpos(lower(${plan.series}), lower(${view.search})) > 0`,
        )
      : undefined,
  );
}

async function monthMarkers(scope: IndexScope, month: string) {
  const { db } = scope;
  const { slots, localDay } = scheduleDates();
  const start = sql`${`${month}-01`}::date`;
  const end = sql`(${start} + interval '1 month')::date`;
  const markers = await db
    .selectDistinct({ date: sql<string>`${localDay}::text` })
    .from(plan)
    .innerJoin(slots, sql`${localDay} >= ${start} AND ${localDay} < ${end}`)
    .where(
      and(
        matchingPlans(scope),
        sql`${plan.date} >= ${start} - ${maxDayOffset}::int`,
        sql`${plan.date} < ${end} + ${maxDayOffset}::int`,
      ),
    )
    .orderBy(sql`${localDay}::text`);
  return markers.map((row) => row.date);
}

// Rank whole plans before expanding the selected day's slots. The page number
// includes matching plans outside the displayed month, even across a year boundary.
async function dayAgenda(scope: IndexScope, day: string) {
  const { db, names } = scope;
  const { slots, localDay } = scheduleDates();
  const order = listOrder(scope);
  const ranked = db
    .select({
      id: plan.id,
      page: sql<number>`((row_number() over (order by ${order}) - 1) / ${pageSize})::int`.as(
        'page',
      ),
    })
    .from(plan)
    .where(matchingPlans(scope))
    .as('ranked');
  const rows = await db
    .select({
      planId: plan.id,
      serviceTypeId: plan.serviceTypeId,
      title: plan.title,
      venue: plan.venue,
      timezone: plan.timezone,
      cancelled: plan.cancelled,
      page: ranked.page,
      slot: sql<PlanTime>`slot`,
    })
    .from(plan)
    .innerJoin(ranked, eq(plan.id, ranked.id))
    .innerJoin(slots, sql`${localDay} = ${day}::date`)
    .where(
      and(
        eq(plan.churchId, scope.churchId),
        sql`${plan.date} BETWEEN ${day}::date - ${maxDayOffset}::int AND ${day}::date + ${maxDayOffset}::int`,
      ),
    )
    .orderBy(sql`slot->>'time'`, plan.id, sql`slot->>'id'`);
  return rows.map(({ slot, ...row }): AgendaEntry => ({
    ...row,
    date: day,
    serviceName: names.get(row.serviceTypeId) ?? '',
    id: slot.id,
    kind: slot.kind,
    time: slot.time,
    label: slot.label,
    minutes: slot.minutes,
  }));
}

async function calendarFor(scope: IndexScope): Promise<PlanCalendar> {
  const day = scope.view.day ?? localDate(scope.timezone);
  const month = scope.view.month ?? day.slice(0, 7);
  const markers = await monthMarkers(scope, month);
  const agenda = day.startsWith(month) && !markers.includes(day) ? [] : await dayAgenda(scope, day);
  return { day, month, markers, agenda };
}

async function staffingSummaries(
  scope: IndexScope,
  rows: PlanSummary[],
  services?: PlanTime[],
): Promise<PlanSummary[]> {
  const { db, churchId, coordinatorId } = scope;
  if (!coordinatorId || !rows.length) {
    return rows;
  }
  const positions = await positionsFor(
    scope,
    rows.map((row) => row.id),
  );
  const accounts = await leaderAccounts(scope, { positions, orders: [] });
  const byPlan = Map.groupBy(positions, (row) => row.planId);
  const featured = rows.find((row) => row.nextService);
  if (services && featured?.nextService) {
    featured.nextService.staffing = await serviceStaffing(
      { ...scope, coordinatorId },
      { plan: featured, services, positions: byPlan.get(featured.id) ?? [] },
    );
  }
  const teams = delegatedLeader(scope.rights)
    ? await ministries({ db, churchId, accounts: await roster(scope, [coordinatorId]) })
    : undefined;
  return rows.map((row) => {
    const all = byPlan.get(row.id) ?? [];
    const slots = teams
      ? all.filter(
          (target) =>
            staffingAccess({
              teams,
              userId: coordinatorId,
              serviceTypeId: row.serviceTypeId,
              target,
            }).led,
        )
      : all;
    const coverage = row.cancelled
      ? undefined
      : roleCoverage(slots.map((slot) => staffingRole(slot, assignee(slot, accounts))));
    return { ...row, ...(coverage && { coverage }) };
  });
}

// Pin one live or upcoming service by its actual start across time zones before pagination.
async function nextService(scope: IndexScope) {
  const { db, view } = scope;
  if (view.tab !== 'upcoming' || servicesLayout(view) !== 'agenda') {
    return null;
  }
  const [next] = await db
    .select({
      id: plan.id,
      start: sql<number>`1000 * extract(epoch FROM min(scheduled.starts_at))`.mapWith(Number),
      services: sql<[string, ...string[]]>`jsonb_agg(
        scheduled.service_id ORDER BY scheduled.starts_at, scheduled.service_id
      )`,
    })
    .from(plan)
    .innerJoin(
      sql`lateral (${scheduleSlots}) scheduled`,
      sql`scheduled.kind = 'service' AND scheduled.ends_at > CURRENT_TIMESTAMP`,
    )
    .where(and(matchingPlans(scope), eq(plan.cancelled, false)))
    .groupBy(plan.id)
    .orderBy(sql`min(scheduled.starts_at)`, plan.id)
    .limit(1);
  return next;
}

export async function readPlanIndex(options: IndexScope) {
  const next = await nextService(options);
  const scope = {
    ...options,
    nextId: planDateOrder(options.view) === 'asc' ? next?.id : undefined,
  };
  const { db, view } = scope;
  const rows = await db
    .select({
      id: plan.id,
      date: plan.date,
      serviceTypeId: plan.serviceTypeId,
      title: plan.title,
      theme: plan.theme,
      venue: plan.venue,
      timezone: plan.timezone,
      series: plan.series,
      cancelled: plan.cancelled,
      times: plan.times,
    })
    .from(plan)
    .where(matchingPlans(scope))
    .orderBy(listOrder(scope))
    .limit(pageSize + 1)
    .offset(view.page * pageSize);
  const page = rows.slice(0, pageSize).map(({ times, timezone, ...row }) => {
    const slots = times.filter((item) => item.kind === 'service');
    const summary: PlanSummary = {
      ...row,
      services: slots.map((item) => slotClock(item, row.date)),
    };
    if (row.id === next?.id) {
      const [serviceId] = next.services;
      summary.nextService = {
        serviceId,
        start: next.start,
        venue: row.venue,
        timezone,
        otherServices: slots
          .filter((slot) => slot.id !== serviceId)
          .map((slot) => ({ date: dateAtOffset(row.date, slot.dayOffset), time: slot.time })),
      };
    }
    return summary;
  });
  const services = next
    ? rows
        .find((row) => row.id === next.id)
        ?.times.filter((slot) => next.services.includes(slot.id))
    : undefined;
  const plans = await staffingSummaries(scope, page, services);
  return { plans, hasNext: rows.length > pageSize, calendar: await calendarFor(scope) };
}

export async function adjacentPlans(scope: ChurchScope & { active: Plan; rights: PlannerRights }) {
  const { db, churchId, active } = scope;
  const entry = sql`jsonb_build_object('id', ${plan.id}, 'title', ${plan.title}, 'date', ${plan.date})`;
  const order = chronology(asc);
  const neighbors = db
    .select({
      id: plan.id,
      previous: sql<AdjacentPlan | null>`lag(${entry}) over (order by ${order})`.as('previous'),
      next: sql<AdjacentPlan | null>`lead(${entry}) over (order by ${order})`.as('next'),
    })
    .from(plan)
    .where(
      and(
        eq(plan.churchId, churchId),
        planFilter(scope.rights),
        eq(plan.serviceTypeId, active.serviceTypeId),
        eq(plan.archived, active.archived),
      ),
    )
    .as('neighbors');
  const [row] = await db.select().from(neighbors).where(eq(neighbors.id, active.id));
  return { previous: row?.previous ?? undefined, next: row?.next ?? undefined };
}

import { and, asc, desc, eq, gte, inArray, lt, or, sql } from 'drizzle-orm';
import type {
  AdjacentPlan,
  AgendaEntry,
  Plan,
  PlanCalendar,
  PlannerView,
  PlanSummary,
  PlanTime,
} from '../../contracts';
import { roleCoverage } from '../../MultiWeek';
import { planChanges } from '../../Publication';
import { localDate, maxDayOffset } from '../../Schedule';
import { plannerPlanTable as plan, plannerPublicationTable as publication } from '../index';
import type { ChurchScope } from './Volunteers';
import { assignee, leaderAccounts, positionsFor, resolveOrder, staffingRole } from './Volunteers';

export const pageSize = 20;
type Source = typeof plan | typeof publication;
type IndexScope = ChurchScope & {
  source: Source;
  view: PlannerView;
  timezone: string;
  names: Map<string, string>;
  coordinatorId?: string;
};

export function dateFilter(tab: PlannerView['tab'], source: Source) {
  const today = sql`(CURRENT_TIMESTAMP AT TIME ZONE ${source.timezone})::date`;
  if (tab === 'archived') {
    return eq(source.archived, true);
  }
  return and(
    eq(source.archived, false),
    tab === 'past' ? lt(source.date, today) : gte(source.date, today),
  );
}

// Schedules are stored in local chronological order, including earlier rehearsals.
export function firstService(source: Source) {
  return sql<string>`jsonb_path_query_first(${source.times}, '$[*] ? (@.kind == "service").time') #>> '{}'`;
}

function chronology(source: Source, direction: typeof asc) {
  return sql`${direction(source.date)}, ${direction(firstService(source))}, ${direction(source.id)}`;
}

function listOrder({ source, view }: IndexScope) {
  return chronology(source, view.tab === 'upcoming' ? asc : desc);
}

function matchingPlans({ source, churchId, view }: IndexScope) {
  return and(
    eq(source.churchId, churchId),
    dateFilter(view.tab, source),
    source === publication ? eq(source.archived, false) : undefined,
    view.serviceTypeId ? eq(source.serviceTypeId, view.serviceTypeId) : undefined,
    view.search
      ? or(
          sql`strpos(lower(${source.title}), lower(${view.search})) > 0`,
          sql`strpos(lower(${source.series}), lower(${view.search})) > 0`,
        )
      : undefined,
  );
}

function scheduleDates(source: Source) {
  // Both the stored date and the offsets are wall dates in the plan's zone.
  return {
    slots: sql`jsonb_array_elements(${source.times}) AS slot`,
    localDay: sql`(${source.date} + (slot->>'dayOffset')::int)`,
  };
}

async function monthMarkers(scope: IndexScope, month: string) {
  const { db, source } = scope;
  const { slots, localDay } = scheduleDates(source);
  const start = sql`${`${month}-01`}::date`;
  const end = sql`(${start} + interval '1 month')::date`;
  const markers = await db
    .selectDistinct({ date: sql<string>`${localDay}::text` })
    .from(source)
    .innerJoin(slots, sql`${localDay} >= ${start} AND ${localDay} < ${end}`)
    .where(
      and(
        matchingPlans(scope),
        sql`${source.date} >= ${start} - ${maxDayOffset}::int`,
        sql`${source.date} < ${end} + ${maxDayOffset}::int`,
      ),
    )
    .orderBy(sql`${localDay}::text`);
  return markers.map((row) => row.date);
}

// Rank whole plans before expanding the selected day's slots. The page number
// includes matching plans outside the displayed month, even across a year boundary.
async function dayAgenda(scope: IndexScope, day: string) {
  const { db, source, names } = scope;
  const { slots, localDay } = scheduleDates(source);
  const order = listOrder(scope);
  const ranked = db
    .select({
      id: source.id,
      page: sql<number>`((row_number() over (order by ${order}) - 1) / ${pageSize})::int`.as(
        'page',
      ),
    })
    .from(source)
    .where(matchingPlans(scope))
    .as('ranked');
  const rows = await db
    .select({
      planId: source.id,
      serviceTypeId: source.serviceTypeId,
      ...(source === publication ? { serviceName: publication.serviceName } : {}),
      title: source.title,
      venue: source.venue,
      timezone: source.timezone,
      cancelled: source.cancelled,
      page: ranked.page,
      slot: sql<PlanTime>`slot`,
    })
    .from(source)
    .innerJoin(ranked, eq(source.id, ranked.id))
    .innerJoin(slots, sql`${localDay} = ${day}::date`)
    .where(
      and(
        eq(source.churchId, scope.churchId),
        sql`${source.date} BETWEEN ${day}::date - ${maxDayOffset}::int AND ${day}::date + ${maxDayOffset}::int`,
      ),
    )
    .orderBy(sql`slot->>'time'`, source.id, sql`slot->>'id'`);
  return rows.map(({ slot, serviceName, ...row }): AgendaEntry => ({
    ...row,
    date: day,
    serviceName: serviceName ?? names.get(row.serviceTypeId) ?? '',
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

// Only published drafts on this page need their orders compared. Keep both
// unredacted orders server-side and resolve linked names in one roster read.
async function draftSummaries(scope: IndexScope, rows: PlanSummary[]): Promise<PlanSummary[]> {
  const { db, churchId, coordinatorId, names } = scope;
  const ids = rows.map((row) => row.id);
  const pairs = await db
    .select({ draft: plan, approved: publication })
    .from(plan)
    .innerJoin(
      publication,
      and(eq(publication.churchId, plan.churchId), eq(publication.id, plan.id)),
    )
    .where(and(eq(plan.churchId, churchId), inArray(plan.id, ids)));
  const orders = pairs.map(({ draft }) => draft.order);
  const positions =
    coordinatorId || orders.some((order) => order.items.some((item) => item.positionId))
      ? await positionsFor(scope, ids)
      : [];
  const accounts = await leaderAccounts(scope, { positions, orders });
  const byPlan = Map.groupBy(positions, (row) => row.planId);
  const comparisons = new Map(pairs.map((pair) => [pair.draft.id, pair]));
  return rows.map((row) => {
    const slots = byPlan.get(row.id) ?? [];
    const coverage =
      coordinatorId && !row.cancelled
        ? roleCoverage(slots.map((slot) => staffingRole(slot, assignee(slot, accounts))))
        : undefined;
    const pair = comparisons.get(row.id);
    const summary = { ...row, ...(coverage && { coverage }) };
    if (!pair) {
      return summary;
    }
    const { draft, approved } = pair;
    const resolved = resolveOrder({ order: draft.order, positions: slots, accounts });
    const serviceName = names.get(draft.serviceTypeId) ?? '';
    const changes = planChanges({ ...draft, ...resolved, serviceName }, approved);
    return { ...summary, publication: changes.length ? 'unpublished_changes' : 'published' };
  });
}

export async function readPlanIndex(scope: IndexScope) {
  const { db, view, source } = scope;
  const rows = await db
    .select({
      id: source.id,
      ...(source === publication ? { serviceName: publication.serviceName } : {}),
      date: source.date,
      serviceTypeId: source.serviceTypeId,
      title: source.title,
      theme: source.theme,
      series: source.series,
      cancelled: source.cancelled,
      times: source.times,
    })
    .from(source)
    .where(matchingPlans(scope))
    .orderBy(listOrder(scope))
    .limit(pageSize + 1)
    .offset(view.page * pageSize);
  const page = rows.slice(0, pageSize).map(({ times, ...row }): PlanSummary => ({
    ...row,
    services: times.filter((item) => item.kind === 'service').map((item) => item.time),
    publication: source === publication ? 'published' : 'draft',
  }));
  const plans = source === plan && page.length ? await draftSummaries(scope, page) : page;
  return { plans, hasNext: rows.length > pageSize, calendar: await calendarFor(scope) };
}

export async function adjacentPlans(scope: ChurchScope & { source: Source; active: Plan }) {
  const { db, churchId, source, active } = scope;
  const entry = sql`jsonb_build_object('id', ${source.id}, 'title', ${source.title}, 'date', ${source.date})`;
  const order = chronology(source, asc);
  const neighbors = db
    .select({
      id: source.id,
      previous: sql<AdjacentPlan | null>`lag(${entry}) over (order by ${order})`.as('previous'),
      next: sql<AdjacentPlan | null>`lead(${entry}) over (order by ${order})`.as('next'),
    })
    .from(source)
    .where(
      and(
        eq(source.churchId, churchId),
        eq(source.serviceTypeId, active.serviceTypeId),
        eq(source.archived, active.archived),
      ),
    )
    .as('neighbors');
  const [row] = await db.select().from(neighbors).where(eq(neighbors.id, active.id));
  return { previous: row?.previous ?? undefined, next: row?.next ?? undefined };
}

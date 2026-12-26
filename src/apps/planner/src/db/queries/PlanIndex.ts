import { and, asc, desc, eq, inArray, not, or, sql } from 'drizzle-orm';
import type {
  AdjacentPlan,
  AgendaEntry,
  OrderItem,
  Plan,
  PlanCalendar,
  PlannerView,
  PlanSummary,
  PlanTime,
} from '../../contracts';
import { servicesLayout } from '../../contracts';
import { roleCoverage } from '../../MultiWeek';
import { delegatedLeader } from '../../permissions';
import type { PlannerRights } from '../../permissions';
import { publicationFields } from '../../Publication';
import { dateAtOffset, localDate, maxDayOffset, slotClock } from '../../Schedule';
import {
  plannerPlanTable as plan,
  plannerPublicationTable as publication,
  plannerServiceTypeTable as service,
} from '../index';
import { planFilter } from './Access';
import { ministries, staffingAccess } from './Ministries';
import { serviceStaffing } from './ServiceStaffing';
import { slotsFor } from './Slots';
import type { ChurchScope } from './Volunteers';
import {
  roster,
  assignee,
  leaderAccounts,
  positionsFor,
  resolveOrder,
  staffingRole,
} from './Volunteers';

export const pageSize = 20;
type Source = typeof plan | typeof publication;
type IndexScope = ChurchScope & {
  source: Source;
  view: PlannerView;
  rights: PlannerRights;
  nextId?: string;
  timezone: string;
  names: Map<string, string>;
  coordinatorId?: string;
};

function scheduleDates(source: Source) {
  // Both the stored date and the offsets are wall dates in the plan's zone.
  return {
    slots: sql`jsonb_array_elements(${source.times}) AS slot`,
    localDay: sql`(${source.date} + coalesce((slot->>'dayOffset')::int, 0))`,
  };
}

export function dateFilter(tab: PlannerView['tab'], source: Source) {
  if (tab === 'archived') {
    return eq(source.archived, true);
  }
  const today = sql`(CURRENT_TIMESTAMP AT TIME ZONE ${source.timezone})::date`;
  const { slots, localDay } = scheduleDates(source);
  // Only resolve recent starts. A 24-hour service can span two midnights
  // when the intervening local day is shortened by a clock change.
  const upcoming = sql`(
    SELECT CASE
      WHEN max(${localDay}) >= ${today} THEN true
      WHEN ${source.cancelled} OR max(${localDay}) < ${today} - 2 THEN false
      ELSE EXISTS (SELECT FROM (${slotsFor(source)}) scheduled
        WHERE scheduled.kind = 'service' AND scheduled.ends_at > CURRENT_TIMESTAMP)
    END FROM ${slots} WHERE slot->>'kind' = 'service'
  )`;
  return and(eq(source.archived, false), tab === 'past' ? not(upcoming) : upcoming);
}

// Pair the plan date with its first local start, even when another service precedes it.
export function firstService(source: Source) {
  return sql<string>`jsonb_path_query_first(${source.times},
    '$[*] ? (@.kind == "service" && (!exists(@.dayOffset) || @.dayOffset == 0)).time') #>> '{}'`;
}

function chronology(source: Source, direction: typeof asc) {
  return sql`${direction(source.date)}, ${direction(firstService(source))}, ${direction(source.id)}`;
}

function listOrder({ source, view, nextId }: IndexScope) {
  const order = chronology(source, view.tab === 'upcoming' ? asc : desc);
  return nextId ? sql`(${source.id} = ${nextId}) DESC, ${order}` : order;
}

function matchingPlans({ source, churchId, view, rights }: IndexScope) {
  return and(
    eq(source.churchId, churchId),
    planFilter(source, rights),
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

type LinkedLeader = Pick<OrderItem, 'id' | 'leader' | 'positionId' | 'memberId'> & {
  approvedUser?: string;
};

// Match orderedItems: the relative order within a section matters. Never send
// both orders to the server just to compare notes or chart references.
function orderedRows(source: Source) {
  return sql`
    SELECT item, row_number() OVER (ORDER BY item->>'section', ordinal) AS sequence
    FROM jsonb_array_elements(${source.order}->'items') WITH ORDINALITY AS entry(item, ordinal)
  `;
}

// Compare static fields here and resolve linked names against the live roster
// below. Explicit service selections are sets. JSON null includes future slots.
const orderComparison = sql<{ changed: boolean; linked: LinkedLeader[] }>`(
  SELECT jsonb_build_object(
    'changed', coalesce(bool_or(
      (d.item - '{leader,positionId,serviceIds}'::text[]) IS DISTINCT FROM
        (p.item - '{leader,positionId,serviceIds}'::text[])
      OR NOT ((d.item->'serviceIds') @> (p.item->'serviceIds')
          AND (d.item->'serviceIds') <@ (p.item->'serviceIds'))
      OR (NOT (d.item ?| '{memberId,positionId}') AND (
        d.item->>'leader' IS DISTINCT FROM p.item->>'leader'
        OR ${publication.leaders} ? (d.item->>'id')
      ))
    ), false),
    'linked', coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'id', d.item->>'id', 'memberId', d.item->>'memberId', 'positionId', d.item->>'positionId',
      'leader', p.item->>'leader', 'approvedUser', ${publication.leaders}->>(d.item->>'id')
    ))) FILTER (WHERE d.item ?| '{memberId,positionId}'), '[]'::jsonb)
  )
  FROM (${orderedRows(plan)}) d FULL JOIN (${orderedRows(publication)}) p USING (sequence)
)`;

async function draftSummaries(
  scope: IndexScope,
  rows: PlanSummary[],
  services?: PlanTime[],
): Promise<PlanSummary[]> {
  const { db, churchId, coordinatorId, names } = scope;
  const ids = rows.map((row) => row.id);
  const pairs = await db
    .select({
      id: plan.id,
      serviceName: publication.serviceName,
      sameDetails: sql<boolean>`${and(
        ...publicationFields.map((field) => eq(plan[field], publication[field])),
        eq(plan.times, publication.times),
        sql`coalesce((select jsonb_agg(note) from jsonb_array_elements(${plan.extraNotes}) note where note->>'audience' <> 'private'), '[]'::jsonb) = ${publication.extraNotes}`,
        sql`(${service.media} || ${plan.media}) = ${publication.media}`,
        eq(plan.serviceTypeId, publication.serviceTypeId),
        sql`${plan.order}->'targetMinutes' IS NOT DISTINCT FROM ${publication.order}->'targetMinutes'`,
      )}`,
      comparison: orderComparison,
    })
    .from(plan)
    .innerJoin(
      service,
      and(eq(service.churchId, plan.churchId), eq(service.id, plan.serviceTypeId)),
    )
    .innerJoin(
      publication,
      and(eq(publication.churchId, plan.churchId), eq(publication.id, plan.id)),
    )
    .where(and(eq(plan.churchId, churchId), inArray(plan.id, ids)));
  const orders = pairs.map(({ comparison }) => ({ items: comparison.linked }));
  const positions =
    coordinatorId || orders.some((order) => order.items.some((item) => item.positionId))
      ? await positionsFor(scope, ids)
      : [];
  const accounts = await leaderAccounts(scope, { positions, orders });
  const byPlan = Map.groupBy(positions, (row) => row.planId);
  const [featured] = rows;
  if (coordinatorId && services && featured?.nextService) {
    featured.nextService.staffing = await serviceStaffing(
      { ...scope, coordinatorId },
      { plan: featured, services, positions: byPlan.get(featured.id) ?? [] },
    );
  }
  const teams =
    coordinatorId && delegatedLeader(scope.rights)
      ? await ministries({ db, churchId, accounts: await roster(scope, [coordinatorId]) })
      : undefined;
  const comparisons = new Map(pairs.map((pair) => [pair.id, pair]));
  return rows.map((row) => {
    const all = byPlan.get(row.id) ?? [];
    const slots =
      teams && coordinatorId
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
    const coverage =
      coordinatorId && !row.cancelled
        ? roleCoverage(slots.map((slot) => staffingRole(slot, assignee(slot, accounts))))
        : undefined;
    const pair = comparisons.get(row.id);
    const summary = { ...row, ...(coverage && { coverage }) };
    if (!pair) {
      return summary;
    }
    const { comparison, serviceName, sameDetails } = pair;
    if (
      !sameDetails ||
      comparison.changed ||
      (names.get(row.serviceTypeId) ?? '') !== serviceName
    ) {
      return { ...summary, publication: 'unpublished_changes' };
    }
    const { order, leaders } = resolveOrder({
      order: { items: comparison.linked, targetMinutes: null },
      positions: all,
      accounts,
    });
    const changed = comparison.linked.some(
      (item, index) =>
        item.leader !== order.items[index]?.leader || item.approvedUser !== leaders[item.id],
    );
    return { ...summary, publication: changed ? 'unpublished_changes' : 'published' };
  });
}

// Pin one live or upcoming service by its actual start across time zones before pagination.
async function nextService(scope: IndexScope) {
  const { db, source, view } = scope;
  if (view.tab !== 'upcoming' || servicesLayout(view) !== 'agenda') {
    return null;
  }
  const [next] = await db
    .select({
      id: source.id,
      start: sql<number>`1000 * extract(epoch FROM min(scheduled.starts_at))`.mapWith(Number),
      services: sql<[string, ...string[]]>`jsonb_agg(
        scheduled.service_id ORDER BY scheduled.starts_at, scheduled.service_id
      )`,
    })
    .from(source)
    .innerJoin(
      sql`lateral (${slotsFor(source)}) scheduled`,
      sql`scheduled.kind = 'service' AND scheduled.ends_at > CURRENT_TIMESTAMP`,
    )
    .where(and(matchingPlans(scope), eq(source.cancelled, false)))
    .groupBy(source.id)
    .orderBy(sql`min(scheduled.starts_at)`, source.id)
    .limit(1);
  return next;
}

export async function readPlanIndex(options: IndexScope) {
  const next = await nextService(options);
  const scope = { ...options, nextId: next?.id };
  const { db, view, source } = scope;
  const rows = await db
    .select({
      id: source.id,
      ...(source === publication ? { serviceName: publication.serviceName } : {}),
      date: source.date,
      serviceTypeId: source.serviceTypeId,
      title: source.title,
      theme: source.theme,
      venue: source.venue,
      timezone: source.timezone,
      series: source.series,
      cancelled: source.cancelled,
      times: source.times,
    })
    .from(source)
    .where(matchingPlans(scope))
    .orderBy(listOrder(scope))
    .limit(pageSize + 1)
    .offset(view.page * pageSize);
  const page = rows.slice(0, pageSize).map(({ times, venue, timezone, ...row }) => {
    const slots = times.filter((item) => item.kind === 'service');
    const summary: PlanSummary = {
      ...row,
      services: slots.map((item) => slotClock(item, row.date)),
      publication: source === publication ? 'published' : 'draft',
    };
    if (row.id === next?.id) {
      const [serviceId] = next.services;
      summary.nextService = {
        serviceId,
        start: next.start,
        venue,
        timezone,
        otherServices: slots
          .filter((slot) => slot.id !== serviceId)
          .map((slot) => ({ date: dateAtOffset(row.date, slot.dayOffset), time: slot.time })),
      };
    }
    return summary;
  });
  const [first] = rows;
  const services =
    next && first?.id === next.id
      ? first.times.filter((slot) => next.services.includes(slot.id))
      : undefined;
  const plans = source === plan && page.length ? await draftSummaries(scope, page, services) : page;
  return { plans, hasNext: rows.length > pageSize, calendar: await calendarFor(scope) };
}

export async function adjacentPlans(
  scope: ChurchScope & { source: Source; active: Plan; rights: PlannerRights },
) {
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
        planFilter(source, scope.rights),
        eq(source.serviceTypeId, active.serviceTypeId),
        eq(source.archived, active.archived),
      ),
    )
    .as('neighbors');
  const [row] = await db.select().from(neighbors).where(eq(neighbors.id, active.id));
  return { previous: row?.previous ?? undefined, next: row?.next ?? undefined };
}

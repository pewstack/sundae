import { and, asc, desc, eq, not, sql } from 'drizzle-orm';
import type { AgendaEntry, PlanTime, PlannerView, ServicesSnapshot } from '../../contracts';
import { localDate, maxDayOffset, slotClock } from '../../Schedule';
import { PlannerViewValidation } from '../../validations';
import { plannerPlanTable as plan, plannerServiceTypeTable as types } from '../index';
import type { PlannerAccess, Scope } from './Access';
import { plannerAccess } from './Access';
import { planFilter, visibleTypes } from './VisibleTypes';

const pageSize = 20;
const serviceType = and(eq(types.churchId, plan.churchId), eq(types.id, plan.serviceTypeId));
const details = {
  id: plan.id,
  date: plan.date,
  title: plan.title,
  venue: plan.venue,
  timezone: plan.timezone,
  series: plan.series,
  times: plan.times,
};

// A late service can end after midnight. Resolve starts in the plan's own time zone.
const slots = sql`jsonb_array_elements(${plan.times}) AS slot`;
const localDay = sql`(${plan.date} + coalesce((slot->>'dayOffset')::int, 0))`;
const upcoming = sql`EXISTS (
  SELECT FROM ${slots} WHERE slot->>'kind' = 'service' AND (
    ${localDay} >= (CURRENT_TIMESTAMP AT TIME ZONE ${plan.timezone})::date OR
    (NOT ${plan.cancelled} AND
      ((${localDay} + (slot->>'time')::time) AT TIME ZONE ${plan.timezone})
        + make_interval(mins => coalesce((slot->>'minutes')::int,60)) > CURRENT_TIMESTAMP)
  )
)`;

type IndexScope = Scope & { access: PlannerAccess; view: PlannerView };

function matching(scope: IndexScope) {
  const { access, view } = scope;
  const period = view.tab === 'past' ? not(upcoming) : upcoming;
  return and(
    eq(plan.churchId, scope.churchId),
    planFilter(access, scope.userId),
    eq(plan.archived, view.tab === 'archived'),
    view.serviceTypeId ? eq(plan.serviceTypeId, view.serviceTypeId) : undefined,
    view.tab === 'archived' ? undefined : period,
  );
}

async function listPlans(scope: IndexScope) {
  const { db, view } = scope;
  const direction = view.tab === 'upcoming' ? asc : desc;
  const first = sql`jsonb_path_query_first(${plan.times},
    '$[*] ? (@.kind == "service" && (!exists(@.dayOffset) || @.dayOffset == 0)).time') #>> '{}'`;
  const rows = await db
    .select({ ...details, serviceName: types.name, cancelled: plan.cancelled })
    .from(plan)
    .innerJoin(types, serviceType)
    .where(matching(scope))
    .orderBy(direction(plan.date), direction(first), plan.id)
    .offset((view.page - 1) * pageSize)
    .limit(pageSize + 1);
  const plans = rows.slice(0, pageSize).map(({ times, ...row }) => ({
    ...row,
    starts: times
      .filter((slot) => slot.kind === 'service')
      .map((slot) => slotClock(slot, row.date)),
  }));
  return { plans, hasNext: rows.length > pageSize };
}

async function calendarFor(scope: IndexScope) {
  const { db, view, access } = scope;
  const day = view.day ?? localDate(access.timezone);
  const month = day.slice(0, 7);
  const start = sql`${`${month}-01`}::date`;
  const end = sql`(${start} + interval '1 month')::date`;
  const filter = and(
    matching(scope),
    sql`${plan.date} >= ${start} - ${maxDayOffset}::int`,
    sql`${plan.date} < ${end} + ${maxDayOffset}::int`,
  );
  const days = await db
    .selectDistinct({ date: sql<string>`${localDay}::text` })
    .from(plan)
    .innerJoin(slots, sql`${localDay} >= ${start} AND ${localDay} < ${end}`)
    .where(filter);
  const rows = await db
    .select({
      planId: plan.id,
      serviceName: types.name,
      title: plan.title,
      venue: plan.venue,
      timezone: plan.timezone,
      cancelled: plan.cancelled,
      slot: sql<PlanTime>`slot`,
    })
    .from(plan)
    .innerJoin(types, serviceType)
    .innerJoin(slots, sql`${localDay} = ${day}::date`)
    .where(filter)
    .orderBy(sql`slot->>'time'`, plan.id, sql`slot->>'id'`);
  const agenda = rows.map(({ slot, ...row }): AgendaEntry => ({
    ...row,
    date: day,
    id: slot.id,
    kind: slot.kind,
    time: slot.time,
    label: slot.label,
  }));
  return { day, month, agenda, markers: days.map((row) => row.date) };
}

// Direct links use the saved plan ID. List filters and dates never choose a fallback plan.
async function selectedPlan(scope: IndexScope, id: string) {
  const { db, access } = scope;
  const [row] = await db
    .select({
      details: {
        ...details,
        version: plan.version,
        serviceTypeId: plan.serviceTypeId,
        theme: plan.theme,
        season: plan.season,
        speaker: plan.speaker,
        worshipLeader: plan.worshipLeader,
        scripture: plan.scripture,
        notes: plan.notes,
      },
      serviceName: types.name,
      archived: plan.archived,
      cancelled: plan.cancelled,
    })
    .from(plan)
    .innerJoin(types, serviceType)
    .where(
      and(
        eq(plan.churchId, scope.churchId),
        eq(plan.id, id),
        planFilter(access, scope.userId),
        access.canViewArchives ? undefined : eq(plan.archived, false),
      ),
    );
  return row;
}

export async function readServices(scope: Scope, input: unknown): Promise<ServicesSnapshot | null> {
  const view = PlannerViewValidation.safeParse(input).data;
  if (!view) {
    return null;
  }
  const access = await plannerAccess(scope);
  if (!access || (!view.plan && view.tab === 'archived' && !access.canViewArchives)) {
    return null;
  }
  const context = { ...scope, view, access };
  const base = {
    view,
    timezone: access.timezone,
    canCreate: access.canCreate,
    canEdit: access.canEdit,
    canArchive: access.canArchive,
    canViewArchives: access.canViewArchives,
    types: await visibleTypes(scope, access),
    plans: [],
    hasNext: false,
  };
  if (view.plan) {
    const selected = await selectedPlan(context, view.plan);
    return selected ? { ...base, selected } : null;
  }
  if (view.layout === 'calendar') {
    return { ...base, calendar: await calendarFor(context) };
  }
  return { ...base, ...(await listPlans(context)) };
}

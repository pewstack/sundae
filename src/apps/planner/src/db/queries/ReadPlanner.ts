import { churchTable } from '@sundae/app-churches/db';
import type { Database } from '@sundae/libs/db';
import { and, asc, desc, eq, getTableColumns, gte, lt, sql } from 'drizzle-orm';
import type { PlannerSnapshot, PlannerView } from '../../contracts';
import { plannerViewSchema } from '../../validations';
import { plannerPlanTable as plan, plannerServiceTypeTable as serviceType } from '../index';

const pageSize = 20;
const { churchId: _church, ...typeFields } = getTableColumns(serviceType);
const { churchId: _owner, ...planFields } = getTableColumns(plan);

function dateFilter(tab: PlannerView['tab']) {
  const today = sql`(CURRENT_TIMESTAMP AT TIME ZONE ${plan.timezone})::date`;
  if (tab === 'archived') {
    return eq(plan.archived, true);
  }
  return and(
    eq(plan.archived, false),
    tab === 'past' ? lt(plan.date, today) : gte(plan.date, today),
  );
}

/**
 * Reads one list page and the requested detail within the verified church.
 * @param options Verified church scope and request data.
 * @returns The visible records, or null for an unavailable target.
 */
export async function readPlanner(options: {
  db: Database;
  churchId: string;
  canEdit: boolean;
  view?: PlannerView;
}): Promise<PlannerSnapshot | null> {
  const { db, churchId, canEdit } = options;
  const parsed = plannerViewSchema.optional().safeParse(options.view);
  if (!parsed.success || (!canEdit && parsed.data?.plan)) {
    return null;
  }
  const view = parsed.data;
  const [church] = await db
    .select({ timezone: churchTable.timezone })
    .from(churchTable)
    .where(eq(churchTable.id, churchId));
  if (!church) {
    return null;
  }
  const types = await db
    .select(typeFields)
    .from(serviceType)
    .where(eq(serviceType.churchId, churchId))
    .orderBy(serviceType.name);
  const base = { ...church, types, plans: [], hasNext: false };
  // Only service types are visible to readers until a published revision exists.
  if (!view || !canEdit) {
    return base;
  }
  const scope = eq(plan.churchId, churchId);
  const order = view.tab === 'upcoming' ? asc : desc;
  // Schedules are chronological, including when a rehearsal precedes the service.
  const firstService = sql`jsonb_path_query_first(${plan.times}, '$[*] ? (@.kind == "service").time')`;
  const rows = await db
    .select({
      id: plan.id,
      date: plan.date,
      serviceTypeId: plan.serviceTypeId,
      title: plan.title,
      theme: plan.theme,
      cancelled: plan.cancelled,
      times: plan.times,
    })
    .from(plan)
    .where(
      and(
        scope,
        dateFilter(view.tab),
        view.serviceTypeId ? eq(plan.serviceTypeId, view.serviceTypeId) : undefined,
      ),
    )
    .orderBy(order(plan.date), order(firstService), order(plan.id))
    .limit(pageSize + 1)
    .offset(view.page * pageSize);

  const id = view.plan ?? rows[0]?.id;
  const [active] = id
    ? await db
        .select(planFields)
        .from(plan)
        .where(and(scope, eq(plan.id, id)))
    : [];
  if (view.plan && !active) {
    return null;
  }
  return {
    ...base,
    active,
    plans: rows.slice(0, pageSize).map(({ times, ...row }) => ({
      ...row,
      services: times.filter((item) => item.kind === 'service').map((item) => item.time),
    })),
    hasNext: rows.length > pageSize,
  };
}

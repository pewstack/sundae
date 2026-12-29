import { and, eq, sql } from 'drizzle-orm';
import type { PlanEdit, PlanChange, PlanResult } from '../../contracts';
import { chronological } from '../../Schedule';
import { PlanChangeValidation } from '../../validations';
import {
  plannerPlanTable as plan,
  plannerServiceTypeTable as types,
  plannerPositionTable as positions,
  plannerCompletionTable as completions,
  plannerLiveTable as live,
} from '../index';
import type { PlannerAccess, Scope } from './Access';
import { plannerAccess } from './Access';
import { planFilter } from './VisibleTypes';

type Editor = Scope & { access: PlannerAccess };

function target(scope: Editor, input: { id: string; version: number }) {
  return and(
    eq(plan.churchId, scope.churchId),
    eq(plan.id, input.id),
    eq(plan.version, input.version),
    planFilter(scope.access, scope.userId),
  );
}

function revision(version: number) {
  return {
    version: version + 1,
    calendarVersion: version + 1,
    calendarUpdatedAt: sql`greatest(date_trunc('second', now()), ${plan.calendarUpdatedAt} + interval '1 second')`,
  };
}

async function changeArchive(
  scope: Editor,
  change: Extract<PlanChange, { type: 'archive' }>,
): Promise<PlanResult> {
  if (!scope.access.canArchive || (!change.archived && !scope.access.canViewArchives)) {
    return 'unavailable';
  }
  const [saved] = await scope.db
    .update(plan)
    .set({ archived: change.archived, ...revision(change.version) })
    .where(and(target(scope, change), eq(plan.archived, !change.archived)))
    .returning({ id: plan.id });
  return saved ? 'ok' : 'conflict';
}

async function validClocks(scope: Scope, edit: PlanEdit) {
  const result = await scope.db.execute(sql`
    SELECT 1 FROM (
      SELECT ${edit.date}::date + (slot->>'dayOffset')::int + (slot->>'time')::time AS local_time
      FROM jsonb_array_elements(${JSON.stringify(edit.times)}::jsonb) AS slot
    ) AS schedule
    WHERE (local_time AT TIME ZONE ${edit.timezone}) AT TIME ZONE ${edit.timezone} <> local_time
    LIMIT 1
  `);
  return result.rows.length === 0;
}

// An upgraded plan can already have commitments or a completed service. Keep its
// schedule intact until rescheduling can reconcile those links.
async function editPlan(scope: Editor, edit: PlanEdit): Promise<PlanResult> {
  const { db } = scope;
  const { id, version, ...fields } = edit;
  const where = and(target(scope, { id, version }), eq(plan.archived, false));
  const [current] = await db
    .select({
      linked: sql<boolean>`EXISTS (SELECT FROM ${positions} p WHERE p.church_id=${plan.churchId} AND p.plan_id=${plan.id})
      OR EXISTS (SELECT FROM ${completions} c WHERE c.church_id=${plan.churchId} AND c.plan_id=${plan.id})
      OR EXISTS (SELECT FROM ${live} l WHERE l.church_id=${plan.churchId} AND l.plan_id=${plan.id})`,
      unchanged: sql<boolean>`${plan.date} = ${fields.date} AND ${plan.timezone} = ${fields.timezone}
      AND ${plan.serviceTypeId} = ${fields.serviceTypeId} AND ${plan.times} = ${JSON.stringify(fields.times)}::jsonb`,
    })
    .from(plan)
    .where(where);
  if (!current) {
    return 'conflict';
  }
  if (current.linked && !current.unchanged) {
    return 'linked_schedule';
  }
  const [saved] = await db
    .update(plan)
    .set({ ...fields, ...revision(version) })
    .where(where)
    .returning({ id: plan.id });
  return saved ? 'ok' : 'conflict';
}

async function savePlan(scope: Editor, edit: PlanEdit): Promise<PlanResult> {
  const { access, db, churchId } = scope;
  if (
    !(edit.version ? access.canEdit : access.canCreate) ||
    (access.allowedIds && !access.allowedIds.includes(edit.serviceTypeId))
  ) {
    return 'unavailable';
  }
  const [type] = await db
    .select({ id: types.id })
    .from(types)
    .where(and(eq(types.churchId, churchId), eq(types.id, edit.serviceTypeId)));
  if (!type) {
    return 'unavailable';
  }
  if (!(await validClocks(scope, edit))) {
    return 'invalid_time';
  }
  const times = chronological(edit.times);
  if (edit.version) {
    return await editPlan(scope, { ...edit, times });
  }
  const [created] = await db
    .insert(plan)
    .values({ ...edit, times, churchId, version: 1 })
    .onConflictDoNothing()
    .returning({ id: plan.id });
  return created ? 'ok' : 'conflict';
}

export async function changePlan(scope: Scope, input: unknown): Promise<PlanResult> {
  const access = await plannerAccess(scope);
  if (!access) {
    return 'unavailable';
  }
  const change = PlanChangeValidation.safeParse(input).data;
  if (!change) {
    return 'invalid_plan';
  }
  const editor = { ...scope, access };
  return change.type === 'plan'
    ? await savePlan(editor, change.plan)
    : await changeArchive(editor, change);
}

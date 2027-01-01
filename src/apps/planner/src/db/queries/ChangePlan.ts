import { and, eq, sql } from 'drizzle-orm';
import type { PlanEdit, PlanChange, PlanResult } from '../../contracts';
import { chronological } from '../../Schedule';
import { PlanChangeValidation } from '../../validations';
import { plannerPlanTable as plan, plannerServiceTypeTable as types } from '../index';
import type { PlannerAccess, Scope } from './Access';
import { plannerAccess } from './Access';

type Editor = Scope & { access: PlannerAccess };

function target(scope: Editor, input: { id: string; version: number }) {
  return and(
    eq(plan.churchId, scope.churchId),
    eq(plan.id, input.id),
    eq(plan.version, input.version),
  );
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
    .set({ archived: change.archived, version: change.version + 1 })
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

async function editPlan(scope: Editor, edit: PlanEdit): Promise<PlanResult> {
  const { db } = scope;
  const { id, version, ...fields } = edit;
  const where = and(target(scope, { id, version }), eq(plan.archived, false));
  const [saved] = await db
    .update(plan)
    .set({ ...fields, version: version + 1 })
    .where(where)
    .returning({ id: plan.id });
  return saved ? 'ok' : 'conflict';
}

async function savePlan(scope: Editor, edit: PlanEdit): Promise<PlanResult> {
  const { access, db, churchId } = scope;
  if (!(edit.version ? access.canEdit : access.canCreate)) {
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
  if (!access?.canReadPlans) {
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

import type { Database, DbExecutor } from '@sundae/libs/db';
import { and, DrizzleQueryError, eq, sql } from 'drizzle-orm';
import type { PlanEdit, PlannerChange, PlannerResult, ServiceType } from '../../contracts';
import { chronological } from '../../Schedule';
import { plannerChangeSchema } from '../../validations';
import { plannerPlanTable as plan, plannerServiceTypeTable as serviceType } from '../index';

type Scope = { db: DbExecutor; churchId: string };

async function saveType(scope: Scope, edit: ServiceType): Promise<PlannerResult> {
  const { db, churchId } = scope;
  const { id, version, ...fields } = edit;
  if (version === 0) {
    await db.insert(serviceType).values({ ...fields, churchId, id });
    return 'ok';
  }
  const [updated] = await db
    .update(serviceType)
    .set({ ...fields, version: version + 1 })
    .where(
      and(
        eq(serviceType.churchId, churchId),
        eq(serviceType.id, id),
        eq(serviceType.version, version),
      ),
    )
    .returning({ id: serviceType.id });
  return updated ? 'ok' : 'conflict';
}

// Round-trip every local clock through the same time zone database used by the list.
// A spring-forward gap would otherwise silently move a rehearsal or a copied service.
async function validClocks(db: DbExecutor, edit: PlanEdit) {
  const result = await db.execute(sql`
    SELECT 1 FROM (
      SELECT ${edit.date}::date + (slot->>'dayOffset')::int + (slot->>'time')::time AS local_time
      FROM jsonb_array_elements(${JSON.stringify(edit.times)}::jsonb) AS slot
    ) AS schedule
    WHERE (local_time AT TIME ZONE ${edit.timezone}) AT TIME ZONE ${edit.timezone} <> local_time
    LIMIT 1
  `);
  return result.rows.length === 0;
}

async function savePlan(scope: Scope, edit: PlanEdit): Promise<PlannerResult> {
  const { db, churchId } = scope;
  const { id, version, ...fields } = edit;
  if (!(await validClocks(db, edit))) {
    return 'invalid_time';
  }
  fields.times = chronological(fields.times);
  if (version === 0) {
    await db.insert(plan).values({ ...fields, churchId, id });
    return 'ok';
  }
  const [updated] = await db
    .update(plan)
    .set({ ...fields, version: version + 1 })
    .where(
      and(
        eq(plan.churchId, churchId),
        eq(plan.id, id),
        eq(plan.version, version),
        eq(plan.archived, false),
      ),
    )
    .returning({ id: plan.id });
  return updated ? 'ok' : 'conflict';
}

async function applyChange(scope: Scope, change: PlannerChange): Promise<PlannerResult> {
  const { db, churchId } = scope;
  if (change.type === 'serviceType') {
    return await saveType(scope, change.serviceType);
  }
  if (change.type === 'plan') {
    return await savePlan(scope, change.plan);
  }
  const target = and(
    eq(plan.churchId, churchId),
    eq(plan.id, change.id),
    eq(plan.version, change.version),
  );
  if (change.type === 'copy') {
    const [source] = await db.select().from(plan).where(target).for('share');
    if (!source) {
      return 'conflict';
    }
    if (source.date === change.date) {
      return 'invalid';
    }
    const { serviceTypeId, timezone, venue, title, theme, scripture, notes, times } = source;
    return await savePlan(scope, {
      id: change.newId,
      version: 0,
      date: change.date,
      serviceTypeId,
      timezone,
      venue,
      title,
      theme,
      scripture,
      notes,
      times,
    });
  }
  const flags =
    change.type === 'cancel' ? { cancelled: change.cancelled } : { archived: change.archived };
  const [updated] = await db
    .update(plan)
    .set({ ...flags, version: change.version + 1 })
    .where(and(target, change.type === 'cancel' ? eq(plan.archived, false) : undefined))
    .returning({ id: plan.id });
  return updated ? 'ok' : 'conflict';
}

/**
 * Commits a validated edit against the version the leader opened.
 * @param options Verified church scope and request data.
 * @returns The result of the attempted change.
 */
export async function changePlanner(options: {
  db: Database;
  churchId: string;
  canEdit: boolean;
  change: unknown;
}): Promise<PlannerResult> {
  if (!options.canEdit) {
    return 'unavailable';
  }
  const parsed = plannerChangeSchema.safeParse(options.change);
  if (!parsed.success) {
    return 'invalid';
  }
  try {
    return await options.db.transaction(
      async (db) => await applyChange({ db, churchId: options.churchId }, parsed.data),
    );
  } catch (error) {
    const cause = error instanceof DrizzleQueryError ? error.cause : undefined;
    if (cause && 'code' in cause) {
      if (cause.code === '23503') {
        return 'invalid';
      }
      if (cause.code === '23505') {
        return 'constraint' in cause && cause.constraint === 'planner_service_type_name_idx'
          ? 'duplicate_type'
          : 'conflict';
      }
    }
    throw error;
  }
}

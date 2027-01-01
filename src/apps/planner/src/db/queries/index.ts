import { findChurchAccess, readChurchApps } from '@sundae/app-churches/queries';
import { permissionsForChurchRole } from '@sundae/app-churches/roles';
import type { Database } from '@sundae/libs/db';
import { and, eq } from 'drizzle-orm';
import { plannerApp } from '../../AppDefinition';
import type { SaveServiceType, ServiceTypesSnapshot } from '../../contracts';
import { ServiceTypeValidation } from '../../validations';
import { plannerServiceTypeTable as types } from '../index';

type Scope = { db: Database; organizationId: string; churchId: string; userId: string };

// Resolve membership and grants on each request, including saves from an already open editor.
async function access(scope: Scope) {
  const church = await findChurchAccess(scope);
  if (!church || church.organizationId !== scope.organizationId) {
    return null;
  }
  const enabled = await readChurchApps(scope);
  if (!enabled.includes(plannerApp.id)) {
    return null;
  }
  const grant = permissionsForChurchRole({
    role: church.role,
    grant: church.grant,
    apps: [plannerApp],
  });
  const actions = grant[plannerApp.permissions[0].key];
  if (!actions?.includes('read')) {
    return null;
  }
  return { timezone: church.timezone, canEdit: actions.includes('write') };
}

export async function readServiceTypes(scope: Scope): Promise<ServiceTypesSnapshot | null> {
  const resolved = await access(scope);
  if (!resolved) {
    return null;
  }
  const rows = await scope.db
    .select({
      id: types.id,
      version: types.version,
      name: types.name,
      venue: types.venue,
      timezone: types.timezone,
      time: types.time,
    })
    .from(types)
    .where(eq(types.churchId, scope.churchId))
    .orderBy(types.name);
  return { ...resolved, types: rows };
}

export async function saveServiceType(scope: Scope, input: unknown): ReturnType<SaveServiceType> {
  const resolved = await access(scope);
  if (!resolved?.canEdit) {
    return 'unavailable';
  }
  const result = ServiceTypeValidation.safeParse(input);
  if (!result.success) {
    return 'invalid';
  }
  const { db, churchId } = scope;
  const { id, version, ...fields } = result.data;
  if (version === 0) {
    const [created] = await db
      .insert(types)
      .values({ ...fields, id, churchId })
      .onConflictDoNothing()
      .returning({ id: types.id });
    return created ? 'ok' : 'duplicate_type';
  }
  try {
    const [updated] = await db
      .update(types)
      .set({ ...fields, version: version + 1 })
      .where(and(eq(types.churchId, churchId), eq(types.id, id), eq(types.version, version)))
      .returning({ id: types.id });
    return updated ? 'ok' : 'conflict';
  } catch (error) {
    const cause = error instanceof Error ? error.cause : null;
    if (cause && typeof cause === 'object' && 'code' in cause && cause.code === '23505') {
      return 'duplicate_type';
    }
    throw error;
  }
}

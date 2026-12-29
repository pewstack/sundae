import { findChurchAccess, readChurchApps } from '@sundae/app-churches/queries';
import { managesChurch, permissionsForChurchRole } from '@sundae/app-churches/roles';
import type { Database } from '@sundae/libs/db';
import { and, eq } from 'drizzle-orm';
import { plannerApp } from '../../AppDefinition';
import type { SaveServiceType, ServiceTypesSnapshot } from '../../contracts';
import { plannerRights } from '../../permissions';
import { ServiceTypeValidation } from '../../validations';
import { plannerServiceTypeTable as types, plannerSettingsTable } from '../index';
import { visibleTypes } from './VisibleTypes';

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
  const rights = plannerRights(grant);
  if (!rights.canRead) {
    return null;
  }
  const [settings] = managesChurch(church.role)
    ? []
    : await scope.db
        .select({ restrictions: plannerSettingsTable.restrictions })
        .from(plannerSettingsTable)
        .where(eq(plannerSettingsTable.churchId, church.id));
  const restriction = settings?.restrictions.find((item) => item.userId === scope.userId);
  return {
    timezone: church.timezone,
    canEdit: rights.canManageTypes && !restriction?.assignedOnly,
    canCreate: rights.canManageTypes && !restriction,
    allowedIds: restriction?.serviceTypeIds,
    assignedOnly: restriction?.assignedOnly ?? false,
    canViewDefaults: rights.canViewDefaults,
  };
}

export async function readServiceTypes(scope: Scope): Promise<ServiceTypesSnapshot | null> {
  const resolved = await access(scope);
  if (!resolved) {
    return null;
  }
  return {
    timezone: resolved.timezone,
    canCreate: resolved.canCreate,
    canEdit: resolved.canEdit,
    types: await visibleTypes(scope, resolved),
  };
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
    if (!resolved.canCreate) {
      return 'unavailable';
    }
    const [created] = await db
      .insert(types)
      .values({ ...fields, id, churchId })
      .onConflictDoNothing()
      .returning({ id: types.id });
    return created ? 'ok' : 'duplicate_type';
  }
  if (resolved.allowedIds && !resolved.allowedIds.includes(id)) {
    return 'unavailable';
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

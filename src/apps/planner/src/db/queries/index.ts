import { and, eq } from 'drizzle-orm';
import type { SaveServiceType, ServiceTypesSnapshot } from '../../contracts';
import { ServiceTypeValidation } from '../../validations';
import { plannerServiceTypeTable as types } from '../index';
import type { Scope } from './Access';
import { plannerAccess } from './Access';
import { visibleTypes } from './VisibleTypes';

export { readServices } from './ReadServices';
export { changePlan } from './ChangePlan';

export async function readServiceTypes(scope: Scope): Promise<ServiceTypesSnapshot | null> {
  const resolved = await plannerAccess(scope);
  if (!resolved) {
    return null;
  }
  return {
    timezone: resolved.timezone,
    canCreate: resolved.canCreateTypes,
    canEdit: resolved.canEditTypes,
    types: await visibleTypes(scope, resolved),
  };
}

export async function saveServiceType(scope: Scope, input: unknown): ReturnType<SaveServiceType> {
  const resolved = await plannerAccess(scope);
  if (!resolved?.canEditTypes) {
    return 'unavailable';
  }
  const result = ServiceTypeValidation.safeParse(input);
  if (!result.success) {
    return 'invalid';
  }
  const { db, churchId } = scope;
  const { id, version, ...fields } = result.data;
  if (version === 0) {
    if (!resolved.canCreateTypes) {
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

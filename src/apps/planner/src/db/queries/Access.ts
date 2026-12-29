import { findChurchAccess, readChurchApps } from '@sundae/app-churches/queries';
import { managesChurch, permissionsForChurchRole } from '@sundae/app-churches/roles';
import type { Database } from '@sundae/libs/db';
import { eq } from 'drizzle-orm';
import { plannerApp } from '../../AppDefinition';
import { plannerRights } from '../../permissions';
import { plannerSettingsTable } from '../index';

export type Scope = { db: Database; organizationId: string; churchId: string; userId: string };

// Resolve membership and grants on each request, including saves from an already open editor.
export async function plannerAccess(scope: Scope) {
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
  const assignedOnly = restriction?.assignedOnly ?? false;
  return {
    timezone: church.timezone,
    canEditTypes: rights.canManageTypes && !assignedOnly,
    canCreateTypes: rights.canManageTypes && !restriction,
    canCreate: rights.canCreate && !assignedOnly,
    canEdit: rights.canEditDetails && !assignedOnly,
    canArchive: rights.canChangeStatus && !assignedOnly,
    canViewArchives: rights.canViewArchives && !assignedOnly,
    allowedIds: restriction?.serviceTypeIds,
    assignedOnly,
    canViewDefaults: rights.canViewDefaults,
  };
}

export type PlannerAccess = NonNullable<Awaited<ReturnType<typeof plannerAccess>>>;

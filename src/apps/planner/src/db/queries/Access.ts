import { findChurchAccess, readChurchApps } from '@sundae/app-churches/queries';
import { permissionsForChurchRole } from '@sundae/app-churches/roles';
import type { Database } from '@sundae/libs/db';
import { plannerApp } from '../../AppDefinition';
import { plannerRights } from '../../permissions';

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
  return { timezone: church.timezone, ...plannerRights(grant) };
}

export type PlannerAccess = NonNullable<Awaited<ReturnType<typeof plannerAccess>>>;

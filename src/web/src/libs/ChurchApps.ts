import { readChurchApps } from '@sundae/app-churches/queries';
import { permissionsForChurchRole } from '@sundae/app-churches/roles';
import type { PermissionAction, PermissionSet } from '@sundae/libs/registry';
import { allows, resolveEnabledApps } from '@sundae/libs/registry';
import { cache } from 'react';
import { getActiveChurch } from '@/libs/ActiveChurch';
import { appCatalog, canAccessPublicApp, navigationFor } from '@/libs/Apps';
import { resolveDashboardApps } from '@/libs/DashboardNavigation';
import { db } from '@/libs/DB';

const getChurchApps = cache(async (churchId: string) => {
  const enabledIds = await readChurchApps({ db, churchId });
  return resolveEnabledApps({ catalog: appCatalog, enabledIds });
});

/**
 * Resolves the apps the active church runs.
 *
 * Kept apart from `Apps.ts` so a client component reading the catalog does not
 * pull the database into its bundle. Cached per request, so several guards and
 * a navigation menu cost one query.
 * @returns Apps that run for the active church, empty without one.
 */
export const getEnabledApps = cache(async () => {
  const church = await getActiveChurch();

  return church ? await getChurchApps(church.id) : [];
});

/**
 * Resolves what the current user may do in the active church.
 *
 * The grant is narrowed to the apps the church actually runs, so a permission
 * for an app it switched off decides nothing.
 * @returns The permissions to decide with, empty without an active church.
 */
const getActiveChurchPermissions = cache(async (): Promise<PermissionSet> => {
  const church = await getActiveChurch();

  if (!church) {
    return {};
  }

  const apps = await getEnabledApps();

  return permissionsForChurchRole({ role: church.role, grant: church.grant, apps });
});

/**
 * Reports whether the current user may act on a resource in the active church.
 * @param resource Resource key an app declared, such as `churches.apps`.
 * @param action Action to take on it.
 * @returns Whether the user's role in the active church allows it.
 */
export const churchCan = async (resource: string, action: PermissionAction) =>
  allows(await getActiveChurchPermissions(), { [resource]: [action] });

/**
 * Uses the same rules for the menu and the destination of a church switch.
 * @param target Verified membership in a new church, or omit for the active one.
 * @returns The user's permitted product apps in catalog order.
 */
export async function getDashboardApps(
  target?: NonNullable<Awaited<ReturnType<typeof getActiveChurch>>>,
) {
  const apps = target ? await getChurchApps(target.id) : await getEnabledApps();
  const permissions = target
    ? permissionsForChurchRole({ role: target.role, grant: target.grant, apps })
    : await getActiveChurchPermissions();

  return resolveDashboardApps({ apps, permissions, navigationFor, canAccessPublicApp });
}

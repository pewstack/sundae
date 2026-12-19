import { findChurchAccess, readChurchApps } from '@sundae/app-churches/queries';
import { permissionsForChurchRole } from '@sundae/app-churches/roles';
import type { PermissionAction, PermissionSet } from '@sundae/libs/registry';
import { allows, resolveEnabledApps } from '@sundae/libs/registry';
import { headers } from 'next/headers';
import { cache } from 'react';
import { appCatalog } from '@/libs/Apps';
import { auth } from '@/libs/Auth';
import { db } from '@/libs/DB';

export { managesChurch } from '@sundae/app-churches/roles';

/**
 * Resolves the church the current request acts on.
 *
 * Membership is checked on every request rather than trusted from the session,
 * so losing access to a church takes effect immediately in an open tab.
 * @returns The active church and the user's role in it, or `null` when the user
 * has no session, has chosen no church, or no longer belongs to it.
 */
export const getActiveChurch = cache(async () => {
  const session = await auth.api.getSession({ headers: await headers() });
  const churchId = session?.session.activeChurchId;

  if (!(session && churchId)) {
    return null;
  }

  const church = await findChurchAccess({ db, churchId, userId: session.user.id });

  if (!church || church.organizationId !== session.session.activeOrganizationId) {
    return null;
  }

  return church;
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

  const apps = resolveEnabledApps({
    catalog: appCatalog,
    enabledIds: await readChurchApps({ db, churchId: church.id }),
  });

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

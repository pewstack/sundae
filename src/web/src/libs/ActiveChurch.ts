import { resolveChurchAccess } from '@sundae/app-churches/access';
import type { PermissionAction, PermissionSet } from '@sundae/libs/registry';
import { allows } from '@sundae/libs/registry';
import { headers } from 'next/headers';
import { cache } from 'react';
import { appCatalog } from '@/libs/Apps';
import { auth } from '@/libs/Auth';
import { db } from '@/libs/DB';

export { managesChurch } from '@sundae/app-churches/roles';

/**
 * Resolves the church and permissions the current request acts on.
 *
 * This is the session half of church access: it turns a cookie into a user ID
 * and hands the rest to the churches app, which decides the same way for any
 * caller. Membership is checked on every request rather than trusted from the
 * session, so losing access to a church takes effect immediately in an open tab.
 * @returns The church access, or `null` when the user has no session, has
 * chosen no church, or no longer belongs to it.
 */
export const getActiveChurchAccess = cache(async () => {
  const session = await auth.api.getSession({ headers: await headers() });
  const churchId = session?.session.activeChurchId;

  if (!(session && churchId)) {
    return null;
  }

  const access = await resolveChurchAccess({
    db,
    catalog: appCatalog,
    churchId,
    userId: session.user.id,
  });

  if (access?.church.organizationId !== session.session.activeOrganizationId) {
    return null;
  }

  return access;
});

/**
 * Resolves the church the current request acts on.
 * @returns The active church and the user's role in it, or `null` without one.
 */
export const getActiveChurch = cache(async () => {
  const access = await getActiveChurchAccess();

  return access?.church ?? null;
});

/**
 * Reports whether the current user may act on a resource in the active church.
 * @param resource Resource key an app declared, such as `churches.apps`.
 * @param action Action to take on it.
 * @returns Whether the user's role in the active church allows it.
 */
export const churchCan = async (resource: string, action: PermissionAction) => {
  const access = await getActiveChurchAccess();
  const permissions: PermissionSet = access?.permissions ?? {};

  return allows(permissions, { [resource]: [action] });
};

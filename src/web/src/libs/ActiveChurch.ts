import { findChurchAccess } from '@sundae/app-churches/queries';
import { headers } from 'next/headers';
import { cache } from 'react';
import { auth } from '@/libs/Auth';
import { db } from '@/libs/DB';

/** Roles that may manage a church, including which apps it runs. */
const managingRoles = new Set(['owner', 'admin']);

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
 * Reports whether a role may change a church's settings.
 * @param role Role held in the church.
 * @returns Whether the role manages the church.
 */
export const managesChurch = (role: string) => managingRoles.has(role);

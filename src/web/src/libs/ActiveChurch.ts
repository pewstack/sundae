import type { ChurchSummary } from '@sundae/app-churches/contracts';
import { findChurchAccess, listChurchesForUser } from '@sundae/app-churches/queries';
import { cache } from 'react';
import { getSession } from '@/libs/Auth';
import { db } from '@/libs/DB';

// The switcher spans organizations. The management page uses just the active group.
export const getChurchGroups = cache(async () => {
  const session = await getSession();
  const groups = new Map<string, { name: string; churches: ChurchSummary[] }>();
  if (!session) {
    return groups;
  }

  const churches = await listChurchesForUser({ db, userId: session.user.id });
  for (const { id, name, role, organizationId, organizationName } of churches) {
    const group = groups.get(organizationId) ?? { name: organizationName, churches: [] };
    group.churches.push({ id, name, role });
    groups.set(organizationId, group);
  }
  return groups;
});

export const getChurches = cache(async () => {
  const [session, groups] = await Promise.all([getSession(), getChurchGroups()]);
  const organizationId = session?.session.activeOrganizationId;
  return organizationId ? (groups.get(organizationId)?.churches ?? []) : [];
});

export const getChurchInOrganization = cache(async (churchId: string) => {
  const session = await getSession();
  if (!session?.session.activeOrganizationId) {
    return null;
  }

  const church = await findChurchAccess({ db, churchId, userId: session.user.id });

  if (!church || church.organizationId !== session.session.activeOrganizationId) {
    return null;
  }

  return church;
});

/**
 * Resolves the church the current request acts on.
 *
 * Membership is checked on every request rather than trusted from the session,
 * so losing access to a church takes effect immediately in an open tab.
 * @returns The active church and the user's role in it, or `null` when the user
 * has no session, has chosen no church, or no longer belongs to it.
 */
export const getActiveChurch = cache(async () => {
  const session = await getSession();
  const churchId = session?.session.activeChurchId;

  if (!(session && churchId)) {
    return null;
  }

  return await getChurchInOrganization(churchId);
});

import type { ChurchSummary } from '@sundae/app-churches/contracts';
import { findChurchAccess, listChurchesForUser } from '@sundae/app-churches/queries';
import { cache } from 'react';
import { getSession } from '@/libs/Auth';
import { db } from '@/libs/DB';

type Group = { name: string; churches: (ChurchSummary & { slug: string })[] };

// The switcher spans organizations. The management page uses just the requested group.
export const getChurchGroups = cache(async () => {
  const session = await getSession();
  const groups = new Map<string, Group>();
  if (!session) {
    return groups;
  }

  const churches = await listChurchesForUser({ db, userId: session.user.id });
  for (const { id, name, slug, role, inherited, organizationId, organizationName } of churches) {
    const group = groups.get(organizationId) ?? { name: organizationName, churches: [] };
    group.churches.push({ id, name, slug, role, inherited });
    groups.set(organizationId, group);
  }
  return groups;
});

export async function getChurches(organizationId: string | null) {
  const groups = await getChurchGroups();
  return organizationId ? (groups.get(organizationId)?.churches ?? []) : [];
}

/** Rechecks membership and the parent organization for the requested church. */
export const getChurchInOrganization = cache(async (organizationId: string, churchId: string) => {
  const session = await getSession();
  if (!session) {
    return null;
  }

  const church = await findChurchAccess({ db, churchId, userId: session.user.id });
  return church?.organizationId === organizationId ? church : null;
});

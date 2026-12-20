import { APIError } from 'better-auth/api';
import { headers } from 'next/headers';
import { cache } from 'react';
import { organizationRolesSection, organizationUsersSection } from '@/libs/AppMenus';
import { auth, getSession } from '@/libs/Auth';

export const getOrganizationId = cache(async () => {
  const session = await getSession();
  return session?.session.activeOrganizationId ?? null;
});

/** Checks the organization grant independently of the selected church. */
export const organizationCan = cache(
  async (
    resource: string,
    action: 'read' | 'write' | 'create' | 'delete' | 'update' | 'cancel',
  ) => {
    if (!(await getOrganizationId())) {
      return false;
    }

    try {
      const { success } = await auth.api.hasPermission({
        headers: await headers(),
        body: { permissions: { [resource]: [action] } },
      });
      return success;
    } catch (error) {
      // A user removed in another tab must still be able to choose a different organization.
      if (error instanceof APIError && error.status === 'UNAUTHORIZED') {
        return false;
      }
      throw error;
    }
  },
);

export async function canOpenOrganizationSection(section: { path: string; permission: string }) {
  // Without an organization, Users only offers a link to setup. No member data is loaded.
  if (!(await getOrganizationId())) {
    return section.path === organizationUsersSection.path;
  }

  if (section.path === organizationRolesSection.path) {
    return (
      (await organizationCan('organizations.settings', 'read')) &&
      (await organizationCan('ac', 'create'))
    );
  }
  return await organizationCan(section.permission, 'read');
}

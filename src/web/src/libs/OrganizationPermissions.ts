import { APIError } from 'better-auth/api';
import { headers } from 'next/headers';
import { cache } from 'react';
import { organizationRolesSection, organizationUsersSection } from '@/libs/AppMenus';
import { auth } from '@/libs/Auth';

/** Binds every permission check to the organization shown in this tab. */
export const organizationPermissions = cache((organizationId: string | null) => {
  const can = cache(
    async (
      resource: string,
      action: 'read' | 'write' | 'create' | 'delete' | 'update' | 'cancel',
    ) => {
      if (!organizationId) {
        return false;
      }

      try {
        const { success } = await auth.api.hasPermission({
          headers: await headers(),
          body: { organizationId, permissions: { [resource]: [action] } },
        });
        return success;
      } catch (error) {
        if (error instanceof APIError && error.status === 'UNAUTHORIZED') {
          return false;
        }
        throw error;
      }
    },
  );

  async function canOpen(section: { path: string; permission: string }) {
    // Without an organization, Users only offers a link to setup.
    if (!organizationId) {
      return section.path === organizationUsersSection.path;
    }
    if (section.path === organizationRolesSection.path) {
      return (await can('organizations.settings', 'read')) && (await can('ac', 'create'));
    }
    return await can(section.permission, 'read');
  }

  return { can, canOpen };
});

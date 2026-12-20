import { organizationClient } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';
import { isReservedOrganizationSlug } from '@/libs/DashboardPaths';
import { organizationAccessControl, organizationAccessRoles } from '@/libs/OrganizationAccess';
import { slugify } from '@/libs/Slug';
import { getBaseUrl } from '@/utils/Helpers';

export const authClient = createAuthClient({
  baseURL: getBaseUrl(),
  // The same access control the server runs, so the client answers a
  // permission question about a built-in role without a round trip.
  plugins: [
    organizationClient({
      ac: organizationAccessControl,
      roles: organizationAccessRoles,
    }),
  ],
});

/**
 * Creates an organization with an available URL, skipping reserved routes.
 * @param name Organization display name.
 * @returns The created organization or a non-collision error from Better Auth.
 */
export async function createOrganization(name: string) {
  const base = slugify(name);
  for (let suffix = 1; ; suffix += 1) {
    const slug = suffix === 1 ? base : `${base}-${suffix}`;
    if (isReservedOrganizationSlug(slug)) {
      continue;
    }
    const result = await authClient.organization.create({ name, slug });
    if (result.error?.code !== 'ORGANIZATION_ALREADY_EXISTS') {
      return result;
    }
  }
}

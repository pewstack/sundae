import { organizationClient } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';
import { isReservedOrganizationSlug } from '@/libs/DashboardPaths';
import { organizationAccessControl, organizationAccessRoles } from '@/libs/OrganizationAccess';
import { selectOrganizationAction } from '@/libs/OrganizationActions';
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
  const create = async (slug: string) => await authClient.organization.create({ name, slug });
  async function attempt(suffix: number): ReturnType<typeof create> {
    const slug = suffix === 1 ? base : `${base}-${suffix}`;
    const result = await create(slug);
    if (result.error?.code === 'ORGANIZATION_ALREADY_EXISTS') {
      return await attempt(suffix + 1);
    }
    return result;
  }
  return await attempt(isReservedOrganizationSlug(base) ? 2 : 1);
}

/**
 * Remembers a workspace after the user creates or joins an organization.
 * @param organizationId Organization the user just joined.
 * @returns The selected workspace or the signed-in entrance if the preference could not be saved.
 */
export async function selectJoinedOrganization(organizationId: string) {
  try {
    return await selectOrganizationAction(organizationId);
  } catch {
    // Creation or acceptance already succeeded. Resolve the membership again without repeating it.
    return '/';
  }
}

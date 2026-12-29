import { organizationClient } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';
import { organizationAccessControl, organizationAccessRoles } from '@/libs/OrganizationAccess';
import { selectOrganizationAction } from '@/libs/OrganizationActions';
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
 * Remembers a workspace after the user creates or joins an organization.
 * @param organizationId - Organization the user just joined.
 * @returns The selected workspace or the signed-in entrance if the preference could not be saved.
 */
export async function selectJoinedOrganization(organizationId: string) {
  try {
    return await selectOrganizationAction(organizationId);
  } catch {
    // Next redacts server action errors, so the cause cannot be narrowed here. The membership
    // already exists either way, so the entrance resolves it on the next request.
    return '/';
  }
}

import { organizationClient } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';
import { organizationAccessControl, organizationAccessRoles } from '@/libs/OrganizationAccess';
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

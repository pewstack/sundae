import { organizationClient } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';
import { getBaseUrl } from '@/utils/Helpers';

export const authClient = createAuthClient({
  baseURL: getBaseUrl(),
  plugins: [organizationClient()],
});

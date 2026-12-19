'use client';

import { OrganizationDashboard } from '@sundae/app-organizations/ui/web';
import { authClient } from '@/libs/AuthClient';

/**
 * Feeds the organizations app this client's Better Auth state and calls.
 *
 * The reactive hooks stay here, so the app package renders the dashboard
 * without knowing which auth library the client runs.
 * @returns The organization dashboard, wired to this client.
 */
export const OrganizationDashboardHost = () => {
  const { data: organizations, refetch: refetchOrganizations } = authClient.useListOrganizations();
  const { data: activeOrganization, refetch: refetchActiveOrganization } =
    authClient.useActiveOrganization();

  return (
    <OrganizationDashboard
      organizations={organizations ?? []}
      activeOrganization={activeOrganization ?? null}
      actions={{
        create: async (input) => {
          const result = await authClient.organization.create(input);

          if (!result.error) {
            await Promise.all([refetchOrganizations(), refetchActiveOrganization()]);
          }

          return result;
        },
        invite: async (input) => {
          const result = await authClient.organization.inviteMember(input);

          if (!result.error) {
            await refetchActiveOrganization();
          }

          return result;
        },
        setActive: async (organizationId) => {
          await authClient.organization.setActive({ organizationId });
          await refetchActiveOrganization();
        },
        removeMember: async (memberIdOrEmail) => {
          await authClient.organization.removeMember({ memberIdOrEmail });
          await refetchActiveOrganization();
        },
      }}
    />
  );
};

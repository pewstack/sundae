'use client';

import type { RoleActions, RoleResource, RoleSummary } from '@sundae/app-organizations/contracts';
import { OrganizationDashboard } from '@sundae/app-organizations/ui/web';
import { authClient } from '@/libs/AuthClient';
import { inviteMemberAction } from '@/libs/OrganizationActions';

/**
 * Feeds the organizations app this client's Better Auth state and calls.
 *
 * The reactive hooks stay here, so the app package renders the dashboard
 * without knowing which auth library the client runs. Roles arrive from the
 * server page instead: they are read and written through server actions.
 * @param props Roles of the active organization and the calls that change them.
 * @returns The organization dashboard, wired to this client.
 */
export const OrganizationDashboardHost = (props: {
  roles: RoleSummary[];
  resources: readonly RoleResource[];
  roleActions: RoleActions;
}) => {
  const { data: organizations, refetch: refetchOrganizations } = authClient.useListOrganizations();
  const { data: activeOrganization, refetch: refetchActiveOrganization } =
    authClient.useActiveOrganization();

  return (
    <OrganizationDashboard
      organizations={organizations ?? []}
      activeOrganization={activeOrganization ?? null}
      roles={props.roles}
      resources={props.resources}
      roleActions={props.roleActions}
      actions={{
        create: async (input) => {
          const result = await authClient.organization.create(input);

          if (!result.error) {
            await Promise.all([refetchOrganizations(), refetchActiveOrganization()]);
          }

          return result;
        },
        invite: async (input) => {
          const result = await inviteMemberAction(input);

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

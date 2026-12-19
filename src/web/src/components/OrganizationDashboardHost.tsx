'use client';

import type { RoleActions, RoleResource, RoleSummary } from '@sundae/app-organizations/contracts';
import { OrganizationDashboard } from '@sundae/app-organizations/ui/web';
import { authClient } from '@/libs/AuthClient';
import { useRouter } from '@/libs/I18nNavigation';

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
  organizationId: string | null;
  canManageRoles: boolean;
  roles: RoleSummary[];
  resources: readonly RoleResource[];
  roleActions: RoleActions;
}) => {
  const router = useRouter();
  const { data: organizations, refetch: refetchOrganizations } = authClient.useListOrganizations();

  return (
    <OrganizationDashboard
      organizations={organizations ?? []}
      activeOrganizationId={props.organizationId}
      canManageRoles={props.canManageRoles}
      roles={props.roles}
      resources={props.resources}
      roleActions={props.roleActions}
      actions={{
        create: async (input) => {
          const result = await authClient.organization.create(input);

          if (!result.error) {
            await refetchOrganizations();
            router.refresh();
          }

          return result;
        },
        setActive: async (organizationId) => {
          await authClient.organization.setActive({ organizationId });
          router.refresh();
        },
      }}
    />
  );
};

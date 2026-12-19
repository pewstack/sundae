import { setRequestLocale } from 'next-intl/server';
import { OrganizationDashboardHost } from '@/components/OrganizationDashboardHost';
import { appCatalog } from '@/libs/Apps';
import { getOrganizationId, organizationCan } from '@/libs/OrganizationPermissions';
import {
  deleteOrganizationRoleAction,
  listOrganizationRolesAction,
  saveOrganizationRoleAction,
} from '@/libs/OrganizationRoleActions';
import { roleResourcesFor } from '@/libs/RoleResources';

export default async function OrganizationPage(props: { params: Promise<{ locale: string }> }) {
  const { locale } = await props.params;
  // oxlint-disable-next-line typescript/no-deprecated -- Keep the shared locale page contract.
  setRequestLocale(locale);

  const canReadSettings = await organizationCan('organizations.settings', 'read');
  const canManageRoles = canReadSettings && (await organizationCan('ac', 'create'));

  return (
    <OrganizationDashboardHost
      organizationId={await getOrganizationId()}
      canManageRoles={canManageRoles}
      roles={canManageRoles ? await listOrganizationRolesAction() : []}
      resources={await roleResourcesFor(appCatalog.apps)}
      roleActions={{ save: saveOrganizationRoleAction, remove: deleteOrganizationRoleAction }}
    />
  );
}

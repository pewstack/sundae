import { OrganizationDashboardHost } from '@/components/OrganizationDashboardHost';
import { appMenus } from '@/libs/AppMenus';
import type { DashboardParams } from '@/libs/DashboardContext';
import { getWorkspace } from '@/libs/DashboardContext';
import { organizationPermissions } from '@/libs/OrganizationPermissions';

export default async function OrganizationPage(props: { params: Promise<DashboardParams> }) {
  const params = await props.params;
  const { organizationId } = await getWorkspace(params, appMenus.organizations.path);
  return (
    <OrganizationDashboardHost
      organizationId={organizationId}
      canUpdate={await organizationPermissions(organizationId).can('organization', 'update')}
    />
  );
}

import { RoleEditor } from '@sundae/app-organizations/ui/web';
import { setRequestLocale } from 'next-intl/server';
import { appMenus, organizationRolesSection } from '@/libs/AppMenus';
import { appCatalog } from '@/libs/Apps';
import type { DashboardParams } from '@/libs/DashboardContext';
import { getWorkspace } from '@/libs/DashboardContext';
import { workspacePath } from '@/libs/DashboardPaths';
import { redirect } from '@/libs/I18nNavigation';
import { organizationPermissions } from '@/libs/OrganizationPermissions';
import {
  deleteOrganizationRoleAction,
  listOrganizationRolesAction,
  saveOrganizationRoleAction,
} from '@/libs/OrganizationRoleActions';
import { roleResourcesFor } from '@/libs/RoleResources';

export default async function PermissionsPage(props: { params: Promise<DashboardParams> }) {
  const params = await props.params;
  const { locale } = params;
  // oxlint-disable-next-line typescript/no-deprecated -- Keep the shared locale page contract.
  setRequestLocale(locale);
  const { root, organizationId } = await getWorkspace(params, organizationRolesSection.path);
  if (
    !organizationId ||
    !(await organizationPermissions(organizationId).canOpen(organizationRolesSection))
  ) {
    return redirect({ href: workspacePath(root, appMenus.organizations.path), locale });
  }
  return (
    <RoleEditor
      standalone
      roles={await listOrganizationRolesAction(organizationId)}
      resources={await roleResourcesFor(appCatalog.apps)}
      actions={{
        save: saveOrganizationRoleAction.bind(null, organizationId),
        remove: deleteOrganizationRoleAction.bind(null, organizationId),
      }}
    />
  );
}

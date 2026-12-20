import { RoleEditor } from '@sundae/app-organizations/ui/web';
import { setRequestLocale } from 'next-intl/server';
import { appMenus, organizationRolesSection } from '@/libs/AppMenus';
import { appCatalog } from '@/libs/Apps';
import { redirect } from '@/libs/I18nNavigation';
import { canOpenOrganizationSection } from '@/libs/OrganizationPermissions';
import {
  deleteOrganizationRoleAction,
  listOrganizationRolesAction,
  saveOrganizationRoleAction,
} from '@/libs/OrganizationRoleActions';
import { roleResourcesFor } from '@/libs/RoleResources';

export default async function PermissionsPage(props: { params: Promise<{ locale: string }> }) {
  const { locale } = await props.params;
  // oxlint-disable-next-line typescript/no-deprecated -- Keep the shared locale page contract.
  setRequestLocale(locale);
  if (!(await canOpenOrganizationSection(organizationRolesSection))) {
    return redirect({ href: appMenus.organizations.path, locale });
  }
  return (
    <RoleEditor
      standalone
      roles={await listOrganizationRolesAction()}
      resources={await roleResourcesFor(appCatalog.apps)}
      actions={{ save: saveOrganizationRoleAction, remove: deleteOrganizationRoleAction }}
    />
  );
}

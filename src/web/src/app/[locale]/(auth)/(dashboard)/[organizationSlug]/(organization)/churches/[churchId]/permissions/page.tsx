import { churchesApp } from '@sundae/app-churches/definition';
import { listChurchRoles } from '@sundae/app-churches/queries';
import { RoleEditor } from '@sundae/app-organizations/ui/web';
import { allows } from '@sundae/libs/registry';
import { setRequestLocale } from 'next-intl/server';
import { churchesSection } from '@/libs/AppMenus';
import { getChurchSettings } from '@/libs/ChurchApps';
import { deleteChurchRoleAction, saveChurchRoleAction } from '@/libs/ChurchRoleActions';
import type { DashboardParams } from '@/libs/DashboardContext';
import { getWorkspace } from '@/libs/DashboardContext';
import { organizationPath } from '@/libs/DashboardPaths';
import { db } from '@/libs/DB';
import { redirect } from '@/libs/I18nNavigation';
import { roleResourcesFor } from '@/libs/RoleResources';

export default async function ChurchPermissionsPage(props: {
  params: Promise<DashboardParams & { churchId: string }>;
}) {
  const params = await props.params;
  const { locale, churchId } = params;
  // oxlint-disable-next-line typescript/no-deprecated -- Keep the shared locale page contract.
  setRequestLocale(locale);
  const { organizationRoot, organizationId } = await getWorkspace(params);
  const listPath = organizationPath(organizationRoot, churchesSection.path);
  if (!organizationId) {
    return redirect({ href: listPath, locale });
  }
  const target = { organizationId, churchId };
  const settings = await getChurchSettings(target);
  const detailPath = `${listPath}/${churchId}`;
  if (!settings || !allows(settings.permissions, { 'churches.roles': ['write'] })) {
    return redirect({ href: settings ? detailPath : listPath, locale });
  }
  const { apps } = settings;
  return (
    <RoleEditor
      standalone
      roles={await listChurchRoles({ db, churchId })}
      resources={await roleResourcesFor(
        apps.toSorted((a, b) => Number(b.id === churchesApp.id) - Number(a.id === churchesApp.id)),
      )}
      actions={{
        save: saveChurchRoleAction.bind(null, target),
        remove: deleteChurchRoleAction.bind(null, target),
      }}
    />
  );
}

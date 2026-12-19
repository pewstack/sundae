import { listChurchRoles } from '@sundae/app-churches/queries';
import { getTranslations } from 'next-intl/server';
import { ChurchDashboardHost } from '@/components/ChurchDashboardHost';
import { getActiveChurch, getChurches } from '@/libs/ActiveChurch';
import { appCatalog } from '@/libs/Apps';
import { createChurchAction, setChurchAppAction } from '@/libs/ChurchActions';
import { churchCan, getEnabledApps } from '@/libs/ChurchApps';
import { deleteChurchRoleAction, saveChurchRoleAction } from '@/libs/ChurchRoleActions';
import { db } from '@/libs/DB';
import { getOrganizationId, organizationCan } from '@/libs/OrganizationPermissions';
import { roleResourcesFor } from '@/libs/RoleResources';

export default async function ChurchesPage() {
  const organizationId = await getOrganizationId();
  const churches = await getChurches();
  const canManageRoles = await churchCan('churches.roles', 'write');

  const activeChurch = await getActiveChurch();
  const enabledApps = await getEnabledApps();
  const running = new Set(enabledApps.map((app) => app.id));
  const t = await getTranslations();
  const roles =
    activeChurch && canManageRoles ? await listChurchRoles({ db, churchId: activeChurch.id }) : [];

  return (
    <ChurchDashboardHost
      churches={churches}
      activeChurchId={activeChurch?.id ?? null}
      canCreate={await organizationCan('churches.settings', 'write')}
      canManage={await churchCan('churches.apps', 'write')}
      canManageRoles={canManageRoles}
      hasOrganization={organizationId !== null}
      apps={appCatalog.apps.map((app) => ({
        id: app.id,
        // Each app owns its own catalogue, so the shell resolves the labels
        name: t(app.nameTransKey),
        description: t(app.descriptionTransKey),
        required: app.required,
        enabled: running.has(app.id),
      }))}
      roles={roles}
      resources={await roleResourcesFor(enabledApps)}
      actions={{
        createChurch: createChurchAction,
        setChurchApp: setChurchAppAction,
      }}
      roleActions={{
        save: saveChurchRoleAction,
        remove: deleteChurchRoleAction,
      }}
    />
  );
}

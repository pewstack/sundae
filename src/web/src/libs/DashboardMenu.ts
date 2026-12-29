import { organizationsApp } from '@sundae/app-organizations/definition';
import { usersApp } from '@sundae/app-users/definition';
import { getTranslations } from 'next-intl/server';
import { getChurchGroups } from '@/libs/ActiveChurch';
import { accountPath, appMenus, churchesSection } from '@/libs/AppMenus';
import { appCatalog, navigationFor } from '@/libs/Apps';
import { canReadChurchSettings, getDashboardApps } from '@/libs/ChurchApps';
import type { DashboardContext } from '@/libs/DashboardContext';
import type { SettingsArea, WorkspaceApp } from '@/libs/DashboardNavigation';
import { churchPath, organizationPath } from '@/libs/DashboardPaths';
import { organizationPermissions } from '@/libs/OrganizationPermissions';

// Resolve the manifest's read checks before calling the synchronous menu resolver.
async function getOrganizationNavigation(organizationId: string | null) {
  const { canOpen } = organizationPermissions(organizationId);
  const restricted = appMenus.organizations.sections.filter((section) => 'permission' in section);
  const access = await Promise.all(
    restricted.map(async (section) => ({
      owner: section.appId,
      permission: section.permission,
      allowed: await canOpen(section),
    })),
  );

  return navigationFor({
    appId: organizationsApp.id,
    canAccessApp: appCatalog.offers,
    hasPermission: (owner, key) =>
      access.some((entry) => entry.owner === owner && entry.permission === key && entry.allowed),
  });
}

/**
 * Composes the church workspace and the settings area it sits inside.
 * @param context - Verified organization and church from the route.
 * @returns Translated destinations and the active church for the signed-in workspace.
 * @throws {Error} When the required Organization menu is missing.
 */
export async function getDashboardMenu(context: DashboardContext) {
  const { organizationRoot, organizationName, organizationId, churchRoot, church } = context;
  const [churchGroups, products, organization, churchSettings, t] = await Promise.all([
    getChurchGroups(),
    getDashboardApps(church),
    getOrganizationNavigation(organizationId),
    canReadChurchSettings(church),
    getTranslations(),
  ]);
  if (!organization) {
    throw new Error('The required Organization workspace is missing');
  }

  // Compare weeks is a Services tab. Its existing destination remains searchable and pinnable.
  function plannerGroup(id: string) {
    switch (id) {
      case 'overview': {
        return null;
      }
      case 'my-schedule': {
        return t('DashboardLayout.personal_group');
      }
      case 'teams':
      case 'templates':
      case 'service-types': {
        return t('DashboardLayout.setup_group');
      }
      default: {
        return t('DashboardLayout.planning_group');
      }
    }
  }

  const apps: WorkspaceApp[] = products.map((app) => ({
    id: app.id,
    path: churchPath(churchRoot, app.path),
    name: t(app.nameTransKey),
    icon: app.appearance?.icon,
    accent: app.appearance?.accent ?? 'pine',
    sections: app.sections.map((section) => ({
      // Pins use the stable manifest path, even when a workspace slug changes.
      pinId: section.path,
      sidebarGroup: app.id === 'planner' ? plannerGroup(section.id) : undefined,
      path: churchPath(churchRoot, section.path),
      name: t(section.labelTransKey),
      icon: section.icon ?? app.appearance?.icon,
    })),
  }));

  const settings: SettingsArea = {
    id: organizationsApp.id,
    path: organizationPath(organizationRoot, organization.path),
    name: t('DashboardLayout.settings_title'),
    accent: organizationsApp.appearance.accent,
    groups: [
      {
        id: usersApp.id,
        name: t('DashboardLayout.account_group'),
        accent: usersApp.appearance.accent,
        sections: [
          {
            pinId: accountPath,
            path: accountPath,
            name: t('DashboardLayout.account_link'),
            icon: usersApp.appearance.icon,
          },
        ],
      },
      {
        id: organizationsApp.id,
        name: organizationName ?? t(organizationsApp.nameTransKey),
        accent: organizationsApp.appearance.accent,
        sections: organization.sections.map((section) => ({
          pinId: section.path,
          path: organizationPath(organizationRoot, section.path),
          name: t(section.labelTransKey),
          icon: section.icon ?? organizationsApp.appearance.icon,
        })),
      },
    ],
  };

  // A landing page can have a different name in the sidebar. Both names should find one result.
  // The apps themselves are their own command group, so only their sections belong here.
  const destinations = new Map<string, { name: string; icon?: string }>();
  for (const app of apps) {
    for (const section of app.sections) {
      if (section.path !== app.path) {
        destinations.set(section.path, { name: section.name, icon: section.icon });
      } else if (section.name !== app.name) {
        destinations.set(section.path, {
          name: t('DashboardLayout.search_landing', { app: app.name, section: section.name }),
          icon: section.icon,
        });
      }
    }
  }

  const groups = Array.from(churchGroups, ([groupId, group]) => ({
    id: groupId,
    name: group.name,
    churches: group.churches.map(({ id, name }) => ({ id, name })),
  }));
  const current = church && churchGroups.get(church.organizationId);
  const duplicateName =
    church &&
    groups.some(
      (group) =>
        group.id !== church.organizationId &&
        group.churches.some((item) => item.name === church.name),
    );

  return {
    churchRoot,
    organizationRoot,
    organizationId,
    organizationName,
    activeChurchId: church?.id ?? null,
    activeChurchName:
      current && duplicateName
        ? t('DashboardLayout.church_in_organization', {
            church: church.name,
            organization: current.name,
          })
        : church?.name,
    churchGroups: groups,
    apps,
    settings,
    churchSettingsPath:
      church && churchSettings
        ? organizationPath(organizationRoot, `${churchesSection.path}/${church.id}`)
        : null,
    churchesPath: organizationPath(organizationRoot, churchesSection.path),
    accountPath,
    destinations: Array.from(destinations, ([id, section]) => ({ id, ...section })),
  };
}

export type DashboardMenu = Awaited<ReturnType<typeof getDashboardMenu>>;

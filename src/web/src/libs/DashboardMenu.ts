import { organizationsApp } from '@sundae/app-organizations/definition';
import { getTranslations } from 'next-intl/server';
import { getActiveChurch, getChurchGroups } from '@/libs/ActiveChurch';
import { accountPath, appMenus } from '@/libs/AppMenus';
import { appCatalog, navigationFor } from '@/libs/Apps';
import { getDashboardApps } from '@/libs/ChurchApps';
import type { WorkspaceApp } from '@/libs/DashboardNavigation';
import { canOpenOrganizationSection } from '@/libs/OrganizationPermissions';

// Resolve the manifest's read checks before calling the synchronous menu resolver.
async function getOrganizationNavigation() {
  const restricted = appMenus.organizations.sections.filter((section) => 'permission' in section);
  const access = await Promise.all(
    restricted.map(async (section) => ({
      owner: section.appId,
      permission: section.permission,
      allowed: await canOpenOrganizationSection(section),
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
 * Composes the Organization workspace and the church's permitted product apps.
 * @returns Translated destinations and the active church for the signed-in workspace.
 * @throws {Error} When the required Organization menu is missing.
 */
export async function getDashboardMenu() {
  const [churchGroups, activeChurch, products, platform, t] = await Promise.all([
    getChurchGroups(),
    getActiveChurch(),
    getDashboardApps(),
    getOrganizationNavigation(),
    getTranslations(),
  ]);
  if (!platform) {
    throw new Error('The required Organization workspace is missing');
  }

  const translateApp = (app: (typeof products)[number]): WorkspaceApp => ({
    id: app.id,
    path: app.path,
    name: t(app.nameTransKey),
    ...app.appearance,
    sections: app.sections.map((section) => ({
      path: section.path,
      name: t(section.labelTransKey),
      icon: section.icon ?? app.appearance?.icon,
    })),
  });

  const apps: [WorkspaceApp, ...WorkspaceApp[]] = [
    translateApp({ ...platform, id: organizationsApp.id, appearance: organizationsApp.appearance }),
    ...products.map(translateApp),
  ];

  // A landing page can have a different name in the sidebar. Both names should find one result.
  const destinations = new Map<string, string>();
  for (const app of apps) {
    destinations.set(app.path, app.name);
    for (const section of app.sections) {
      const name =
        section.path === app.path && section.name !== app.name
          ? t('DashboardLayout.search_landing', { app: app.name, section: section.name })
          : section.name;
      destinations.set(section.path, name);
    }
  }
  destinations.set(accountPath, t('DashboardLayout.account_link'));

  const groups = Array.from(churchGroups, ([organizationId, group]) => ({
    id: organizationId,
    name: group.name,
    churches: group.churches.map(({ id, name }) => ({ id, name })),
  }));
  const current = activeChurch && churchGroups.get(activeChurch.organizationId);
  const duplicateName =
    activeChurch &&
    groups.some(
      (group) =>
        group.id !== activeChurch.organizationId &&
        group.churches.some((church) => church.name === activeChurch.name),
    );

  return {
    activeChurchId: activeChurch?.id ?? null,
    activeChurchName:
      current && duplicateName
        ? t('DashboardLayout.church_in_organization', {
            church: activeChurch.name,
            organization: current.name,
          })
        : activeChurch?.name,
    churchGroups: groups,
    apps,
    accountPath,
    destinations: Array.from(destinations, ([id, name]) => ({ id, name })),
  };
}

export type DashboardMenu = Awaited<ReturnType<typeof getDashboardMenu>>;

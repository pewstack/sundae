import { organizationsApp } from '@sundae/app-organizations/definition';
import { getTranslations } from 'next-intl/server';
import { getChurchGroups } from '@/libs/ActiveChurch';
import { accountPath, appMenus } from '@/libs/AppMenus';
import { appCatalog, navigationFor } from '@/libs/Apps';
import { getDashboardApps } from '@/libs/ChurchApps';
import type { DashboardContext } from '@/libs/DashboardContext';
import type { WorkspaceApp } from '@/libs/DashboardNavigation';
import { workspacePath } from '@/libs/DashboardPaths';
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
 * Composes the Organization workspace and the church's permitted product apps.
 * @param context Verified organization and church from the route.
 * @returns Translated destinations and the active church for the signed-in workspace.
 * @throws {Error} When the required Organization menu is missing.
 */
export async function getDashboardMenu(context: DashboardContext) {
  const { root, church: activeChurch, organizationId } = context;
  const [churchGroups, products, platform, t] = await Promise.all([
    getChurchGroups(),
    getDashboardApps(activeChurch),
    getOrganizationNavigation(organizationId),
    getTranslations(),
  ]);
  if (!platform) {
    throw new Error('The required Organization workspace is missing');
  }

  const translateApp = (app: (typeof products)[number]): WorkspaceApp => ({
    id: app.id,
    path: workspacePath(root, app.path),
    name: t(app.nameTransKey),
    icon: app.appearance?.icon,
    accent: app.appearance?.accent ?? 'pine',
    sections: app.sections.map((section) => ({
      // Pins use the stable manifest path, even when a workspace slug changes.
      pinId: section.path,
      path: workspacePath(root, section.path),
      name: t(section.labelTransKey),
      icon: section.icon ?? app.appearance?.icon,
    })),
  });

  const apps: [WorkspaceApp, ...WorkspaceApp[]] = [
    translateApp({ ...platform, id: organizationsApp.id, appearance: organizationsApp.appearance }),
    ...products.map(translateApp),
  ];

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
  const current = activeChurch && churchGroups.get(activeChurch.organizationId);
  const duplicateName =
    activeChurch &&
    groups.some(
      (group) =>
        group.id !== activeChurch.organizationId &&
        group.churches.some((church) => church.name === activeChurch.name),
    );

  return {
    root,
    organizationId,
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
    destinations: Array.from(destinations, ([id, section]) => ({ id, ...section })),
  };
}

export type DashboardMenu = Awaited<ReturnType<typeof getDashboardMenu>>;

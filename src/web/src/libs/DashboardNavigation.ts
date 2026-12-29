import type { Restriction } from '@sundae/app-planner/contracts';
import { plannerRights, restrictRights } from '@sundae/app-planner/permissions';
import type { AppDefinition, createNavigationResolver, PermissionSet } from '@sundae/libs/registry';
import { allows, normalizeAppPath } from '@sundae/libs/registry';
import {
  plannerHistorySection,
  plannerOpeningsSection,
  plannerTeamsSection,
  plannerTemplatesSection,
} from './AppMenus';

/**
 * Resolves the dashboard menu before sending destinations to the client.
 * @param options - Enabled apps and request-specific access rules.
 * @param options.apps - Apps the church runs, in catalog order.
 * @param options.permissions - Current church grant.
 * @param options.navigationFor - Resolver for the client's mounted routes.
 * @param options.canAccessPublicApp - Identifies apps mounted outside the dashboard.
 * @returns Accessible product apps with their own sections first.
 */
export function resolveDashboardApps<Key extends string>(options: {
  apps: readonly AppDefinition<Key>[];
  permissions: PermissionSet;
  restriction?: Restriction;
  navigationFor: ReturnType<typeof createNavigationResolver<Key>>;
  canAccessPublicApp: (id: string) => boolean;
}) {
  const canRead = (key: string) => allows(options.permissions, { [key]: ['read'] });
  const planner = restrictRights(plannerRights(options.permissions), options.restriction);
  const products = options.apps.filter(
    (app) =>
      !app.required &&
      !options.canAccessPublicApp(app.id) &&
      (!app.permissions?.length || app.permissions.some((resource) => canRead(resource.key))),
  );
  const accessible = new Set(products.map((app) => app.id));

  return products.flatMap((app) => {
    const menu = options.navigationFor({
      appId: app.id,
      canAccessApp: (id) => accessible.has(id),
      hasPermission: (owner, key) => accessible.has(owner) && canRead(key),
    });

    const sections = menu?.sections.filter(
      (section) =>
        (section.path !== plannerHistorySection.path ||
          (accessible.has('songs') && planner.canViewHistory)) &&
        (section.path !== plannerTeamsSection.path || planner.canManageTeams) &&
        (section.path !== plannerTemplatesSection.path || planner.canViewTemplates) &&
        (section.path !== plannerOpeningsSection.path || planner.canViewTeam),
    );
    if (!menu || !sections?.length) {
      return [];
    }

    return [
      {
        id: app.id,
        path: menu.path,
        nameTransKey: menu.nameTransKey,
        appearance: app.appearance,
        sections: [
          ...sections.filter((section) => section.appId === app.id),
          ...sections.filter((section) => section.appId !== app.id),
        ],
      },
    ];
  });
}

export type Destination = {
  path: string;
  name: string;
  icon?: string;
};

export type WorkspaceSection = Destination & { pinId: string; sidebarGroup?: string | null };

export type WorkspaceApp = Destination & {
  id: string;
  accent?: string;
  sections: WorkspaceSection[];
};

/**
 * Everything outside the active church: the personal account and the
 * organization the church belongs to, grouped by the scope each one covers.
 */
export type SettingsArea = {
  id: string;
  path: string;
  name: string;
  accent?: string;
  groups: { id: string; name: string; accent: string; sections: WorkspaceSection[] }[];
};

/**
 * Resolves a record route to the most specific mounted destination.
 * @param items - Destinations visible to the user.
 * @param pathname - Current path relative to the locale root.
 * @returns The closest matching destination, if any.
 */
export function activeDestination<T extends { path: string }>(
  items: readonly T[],
  pathname: string,
) {
  const path = normalizeAppPath(pathname);
  return items
    .filter((item) => path === item.path || path.startsWith(`${item.path}/`))
    .toSorted((a, b) => b.path.length - a.path.length)[0];
}

/**
 * Leaves record IDs and filters in their original church.
 * @param apps - Apps accessible in the new church.
 * @param appId - App open in the previous church.
 * @returns The same app's landing page, or nothing when the church does not run it.
 */
export function churchLanding(apps: readonly { id: string; path: string }[], appId: string) {
  return apps.find((app) => app.id === appId)?.path;
}

export function settingsSections(settings: SettingsArea) {
  return settings.groups.flatMap((group) => group.sections);
}

/**
 * Chooses the shell the current route belongs to.
 *
 * Every church sits inside its organization's path, so the organization root
 * prefixes each app. The church's own mounts are the more specific match and
 * decide first; everything else belongs to the settings area.
 * @param options - Apps the active church runs and where the reader is.
 * @param options.apps - Product apps in catalog order.
 * @param options.pathname - Current path relative to the locale root.
 * @returns The active app with the tabs to show beside it, or the settings area.
 */
export function dashboardView(options: { apps: readonly WorkspaceApp[]; pathname: string }) {
  const { apps, pathname } = options;
  // A section can live outside the host's root. Prefer the app's own mount when paths tie.
  const mounts = [
    ...apps.map((app) => ({ ...app, host: app })),
    ...apps.flatMap((host) => host.sections.map((section) => ({ ...section, host }))),
  ];
  const app = activeDestination(mounts, pathname)?.host;
  if (!app) {
    return { mode: 'settings' as const };
  }

  const shortcuts = apps.slice(0, 3);
  if (!shortcuts.includes(app)) {
    shortcuts.splice(-1, 1, app);
  }
  return { mode: 'workspace' as const, app, shortcuts };
}

import type { AppDefinition } from './AppDefinition';

/**
 * Destination a client mounts inside an app's menu. `appId` names the app that
 * owns the destination, which lets one app's menu list another app's pages.
 */
export type AppMenuSection<TransKey extends string> = {
  id: string;
  appId: string;
  labelTransKey: TransKey;
  path: string;
  icon?: string;
  /** References a permission declared by `appId`. */
  permission?: string;
};

/** Where a client mounts an app and the destinations its menu lists. */
export type AppMenuManifest<TransKey extends string> = {
  path: string;
  sections?: readonly AppMenuSection<TransKey>[];
};

type AppMenu<TransKey extends string> = {
  path: string;
  nameTransKey: TransKey;
  appearance: AppDefinition['appearance'];
  sections: AppMenuSection<TransKey>[];
};

/**
 * Normalizes a destination for links, duplicate detection and active menu state.
 * @param path Path relative to the locale root.
 * @returns The path without trailing slashes, preserving the root slash.
 */
export const normalizeAppPath = (path: string) => {
  let end = path.length;

  while (end > 0 && path[end - 1] === '/') {
    end -= 1;
  }

  return path.slice(0, end) || '/';
};

const checkDestinations = <TransKey extends string>(
  hostId: string,
  sections: readonly AppMenuSection<TransKey>[],
  permissions: ReadonlyMap<string, ReadonlySet<string>>,
) => {
  const ids = new Set<string>();
  const paths = new Set<string>();

  for (const section of sections) {
    const owned = permissions.get(section.appId);

    if (!owned) {
      throw new Error(`Unknown app in the "${hostId}" menu: ${section.appId}`);
    }

    if (section.permission !== undefined && !owned.has(section.permission)) {
      throw new Error(`Undeclared permission in "${section.appId}": ${section.permission}`);
    }

    if (ids.has(section.id) || paths.has(section.path)) {
      throw new Error(
        `Duplicate navigation ID or path in "${hostId}": ${section.id} (${section.path})`,
      );
    }

    ids.add(section.id);
    paths.add(section.path);
  }
};

/**
 * Builds the menus a client declares and leaves access decisions to each request.
 * @param options Navigation settings.
 * @param options.apps Every installed app, whether or not a deployment runs it.
 * @param options.menus Destinations this client mounts, keyed by the app hosting the menu.
 * @returns A resolver for the current user's view of an app's menu.
 * @throws {Error} When a menu names an unknown app, an undeclared permission or a duplicate destination.
 */
export const createNavigationResolver = <TransKey extends string>(options: {
  apps: readonly AppDefinition<TransKey>[];
  menus: Readonly<Record<string, AppMenuManifest<TransKey>>>;
}) => {
  const permissions = new Map<string, ReadonlySet<string>>(
    options.apps.map((app) => [app.id, new Set((app.permissions ?? []).map(({ key }) => key))]),
  );
  const menus = new Map<string, AppMenu<TransKey>>();
  const installed = new Map(options.apps.map((app) => [app.id, app]));

  for (const [hostId, manifest] of Object.entries(options.menus)) {
    const host = installed.get(hostId);

    if (!host) {
      throw new Error(`No installed app package provides the menu host: ${hostId}`);
    }

    const declared = manifest.sections?.length
      ? manifest.sections
      : [
          {
            id: host.id,
            appId: host.id,
            labelTransKey: host.nameTransKey,
            path: manifest.path,
            icon: host.appearance?.icon,
          },
        ];
    const sections = declared.map((section) => ({
      ...section,
      path: normalizeAppPath(section.path),
    }));

    checkDestinations(host.id, sections, permissions);
    menus.set(host.id, {
      path: normalizeAppPath(manifest.path),
      nameTransKey: host.nameTransKey,
      appearance: host.appearance,
      sections,
    });
  }

  return (resolve: {
    appId: string;
    canAccessApp: (appId: string) => boolean;
    hasPermission?: (appId: string, permission: string) => boolean;
  }) => {
    const menu = menus.get(resolve.appId);

    if (!menu || !resolve.canAccessApp(resolve.appId)) {
      return null;
    }

    const sections = menu.sections.filter(
      (section) =>
        resolve.canAccessApp(section.appId) &&
        (section.permission === undefined ||
          resolve.hasPermission?.(section.appId, section.permission)),
    );

    // A restricted landing section must not remain reachable through the app tile.
    const landing = menu.sections.find((section) => section.path === menu.path);
    const path = landing && !sections.includes(landing) ? sections[0]?.path : menu.path;

    return path ? { ...menu, path, sections } : null;
  };
};

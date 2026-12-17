import type { AppDefinition, AppSection } from './AppDefinition';

type MenuSection<Key extends string> = AppSection<Key> & { ownerId: string };

type AppMenu<Key extends string> = {
  nameKey: Key;
  accent?: string;
  sections: MenuSection<Key>[];
};

/**
 * Normalizes a destination for links, duplicate detection and active menu state.
 * @param path Path relative to the locale root.
 * @returns The path without trailing slashes, preserving the root slash.
 */
export const normalizeAppPath = (path: string) => path.replace(/\/+$/u, '') || '/';

const menuSection = <Key extends string>(section: AppSection<Key>, ownerId: string) => ({
  ...section,
  path: normalizeAppPath(section.path),
  ownerId,
});

const collectContributions = <Key extends string>(apps: readonly AppDefinition<Key>[]) => {
  const targets = new Map<string, MenuSection<Key>[]>();

  for (const app of apps) {
    for (const item of app.contributes ?? []) {
      if (item.type === 'navigation') {
        const sections = targets.get(item.target) ?? [];
        sections.push(menuSection(item, app.id));
        targets.set(item.target, sections);
      }
    }
  }

  return targets;
};

const checkDestinations = (hostId: string, sections: AppSection<string>[]) => {
  const ids = new Set<string>();
  const paths = new Set<string>();

  for (const section of sections) {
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
 * Builds menus in installation order and leaves access decisions to each request.
 * @param apps Enabled apps in this deployment.
 * @returns A resolver for the current user's view of an app's menu.
 * @throws {Error} When two destinations in one menu share an ID or path.
 */
export const createNavigationResolver = <Key extends string>(
  apps: readonly AppDefinition<Key>[],
) => {
  const menus = new Map<string, AppMenu<Key>>();
  const targets = collectContributions(apps);

  for (const host of apps) {
    const { home } = host;
    if (!home) {
      continue;
    }

    const native = home.sections?.length
      ? home.sections
      : [{ id: host.id, labelKey: host.nameKey, path: home.path, icon: host.appearance?.icon }];
    const sections = native.map((section) => menuSection(section, host.id));
    const target = `${host.id}.navigation`;
    if (host.extensionPoints?.includes(target)) {
      sections.push(...(targets.get(target) ?? []));
    }

    checkDestinations(host.id, sections);
    menus.set(host.id, { nameKey: host.nameKey, accent: host.appearance?.accent, sections });
  }

  return (options: {
    appId: string;
    canAccessApp: (appId: string) => boolean;
    hasPermission?: (ownerId: string, permission: string) => boolean;
  }) => {
    const menu = menus.get(options.appId);
    if (!menu || !options.canAccessApp(options.appId)) {
      return null;
    }

    const sections = menu.sections.filter(
      (section) =>
        options.canAccessApp(section.ownerId) &&
        (section.permission === undefined ||
          options.hasPermission?.(section.ownerId, section.permission)),
    );

    return { ...menu, sections };
  };
};

import { counterApp } from '@sundae/app-counter/definition';
import { sundaeConfig } from '@sundae/config';
import { createAppRegistry, createNavigationResolver, normalizeAppPath } from '@sundae/core/apps';
import { appMenus } from '@/libs/AppMenus';

// Only the shell decides which apps belong in public navigation and the sitemap.
const publicApps = [counterApp];

/**
 * Apps this build ships. Installing a package makes an app available;
 * `apps` in `sundae.config.ts` decides which of them this build runs.
 *
 * Routes and navigation entries stay in `src/app` and `AppMenus.ts`: the shell
 * owns information architecture, the registry owns availability.
 */
export const apps = createAppRegistry({
  installed: publicApps,
  enabled: sundaeConfig.apps,
});

const isPublicApp = (id: string) => publicApps.some((app) => app.id === id);

/**
 * Decides access on public pages, which carry no organization context.
 * @param id App identifier to check.
 * @returns Whether this build runs the app and lists it publicly.
 */
export const canAccessPublicApp = (id: string) => apps.isEnabled(id) && isPublicApp(id);

export const navigationFor = createNavigationResolver({ apps: publicApps, menus: appMenus });

const installedById = new Map<string, (typeof publicApps)[number]>(
  publicApps.map((app) => [app.id, app]),
);

export const publicAppLinks = Object.entries(appMenus).flatMap(([id, menu]) => {
  const app = installedById.get(id);

  return app && canAccessPublicApp(id)
    ? [
        {
          id,
          nameTransKey: app.nameTransKey,
          descriptionTransKey: app.descriptionTransKey,
          path: normalizeAppPath(menu.path),
        },
      ]
    : [];
});

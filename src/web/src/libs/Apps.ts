import { churchesApp } from '@sundae/app-churches/definition';
import { counterApp } from '@sundae/app-counter/definition';
import { mcpApp } from '@sundae/app-mcp/definition';
import { organizationsApp } from '@sundae/app-organizations/definition';
import { plannerApp } from '@sundae/app-planner/definition';
import { songsApp } from '@sundae/app-songs/definition';
import { usersApp } from '@sundae/app-users/definition';
import { sundaeConfig } from '@sundae/config';
import {
  createAppCatalog,
  createNavigationResolver,
  normalizeAppPath,
} from '@sundae/libs/registry';
import { appMenus } from '@/libs/AppMenus';

// Only the shell decides which apps belong in public navigation and the sitemap.
const publicApps = [counterApp];

/**
 * Platform apps every deployment runs. They are offered whether or not
 * `sundae.config.ts` names them, and no church can switch them off.
 */
const platformApps = [usersApp, organizationsApp, churchesApp];

/** Every app package linked into this client, public or behind a church. */
const installedApps = [...platformApps, ...publicApps, songsApp, mcpApp, plannerApp];

/**
 * Apps this build offers. Installing a package makes an app available and
 * `settings.apps` in `sundae.config.ts` decides which of them a church may run.
 *
 * Routes and navigation entries stay in `src/app` and `AppMenus.ts`: the shell
 * owns information architecture, the catalog owns availability.
 */
export const appCatalog = createAppCatalog({
  installed: installedApps,
  offered: sundaeConfig.settings.apps,
});

const publicAppById = new Map<string, (typeof publicApps)[number]>(
  publicApps.map((app) => [app.id, app]),
);

// Keep member links on the destination's access screen even if the church is unavailable.
export const churchAppPaths = Object.entries(appMenus).flatMap(([id, menu]) => {
  if (publicAppById.has(id) || platformApps.some((app) => app.id === id)) {
    return [];
  }
  return 'sections' in menu ? menu.sections.map((section) => section.path) : [menu.path];
});

/**
 * Decides access on public pages, which carry no church context.
 * @param id - App identifier to check.
 * @returns Whether this build offers the app and lists it publicly.
 */
export const canAccessPublicApp = (id: string) => appCatalog.offers(id) && publicAppById.has(id);

export const navigationFor = createNavigationResolver({ apps: installedApps, menus: appMenus });

export const publicAppLinks = Object.entries(appMenus).flatMap(([id, menu]) => {
  const app = publicAppById.get(id);

  return app && canAccessPublicApp(id)
    ? [
        {
          id,
          nameTransKey: app.nameTransKey,
          palette: app.appearance.accent,
          descriptionTransKey: app.descriptionTransKey,
          path: normalizeAppPath(menu.path),
        },
      ]
    : [];
});

// Public pages share a layout, so the active route also colors its header and footer.
export const publicAppRoutes = [
  ...publicAppLinks.map(({ path, palette }) => ({ path, palette })),
  { path: '/sign-in', palette: usersApp.appearance.accent },
  { path: '/sign-up', palette: usersApp.appearance.accent },
  { path: '/accept-invitation', palette: organizationsApp.appearance.accent },
];

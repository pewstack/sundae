import { counterApp } from '@sundae/app-counter/definition';
import { sundaeConfig } from '@sundae/config';
import { createAppRegistry, normalizeAppPath } from '@sundae/core/apps';

// Only the shell decides which app homes belong in public navigation and the sitemap.
const publicApps = [counterApp];

/**
 * Apps this build ships. Installing a package makes an app available;
 * `apps` in `sundae.config.ts` decides which of them this build runs.
 *
 * Routes and navigation entries stay in `src/app`: the shell owns information
 * architecture, the registry owns availability.
 */
export const apps = createAppRegistry({
  installed: publicApps,
  enabled: sundaeConfig.apps,
});

export const isPublicApp = (id: string) => publicApps.some((app) => app.id === id);

export const publicAppLinks = apps.apps
  .filter((app) => app.home !== undefined)
  .filter((app) => isPublicApp(app.id))
  .map((app) => ({
    id: app.id,
    nameKey: app.nameKey,
    descriptionKey: app.descriptionKey,
    path: normalizeAppPath(app.home.path),
  }));

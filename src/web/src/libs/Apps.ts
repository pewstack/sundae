import { counterApp } from '@sundae/app-counter/definition';
import { sundaeConfig } from '@sundae/config';
import { createAppRegistry } from '@sundae/core/apps';

/**
 * Apps this build ships. Installing a package makes an app available;
 * `apps` in `sundae.config.ts` decides which of them this build runs.
 *
 * Routes and navigation entries stay in `src/app`: the shell owns information
 * architecture, the registry owns availability.
 */
export const apps = createAppRegistry({
  installed: [counterApp],
  enabled: sundaeConfig.apps,
});

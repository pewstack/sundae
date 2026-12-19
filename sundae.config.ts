import type { SundaeConfig } from '@sundae/libs/config';

/**
 * Configuration for this deployment, read at build time by every client.
 *
 * `apps` lists the product apps the build ships: an installed package that is
 * not listed here does not run. Changing it takes a rebuild.
 *
 * A deployment is free to rename the product here; `Sundae` is the default.
 */
export const sundaeConfig: SundaeConfig = {
  name: 'Sundae',
  i18n: {
    locales: ['en', 'fr', 'sv', 'ru'],
    defaultLocale: 'en',
  },
  apps: ['counter'],
};

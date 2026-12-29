import type { SundaeConfig } from '@sundae/libs/config';

/**
 * Configuration for this deployment, read at build time by every client.
 *
 * `settings.apps` lists the product apps the build ships: an installed package
 * that is not listed here does not run. `settings.allowSignup` decides whether
 * a visitor may create their own account. Changing either takes a rebuild.
 *
 * A deployment is free to rename the product here; `Sundae` is the default.
 */
export const sundaeConfig: SundaeConfig = {
  name: 'Sundae',
  i18n: {
    locales: ['en', 'fr', 'sv', 'ru'],
    defaultLocale: 'en',
  },
  settings: {
    allowSignup: true,
    apps: ['counter', 'songs', 'planner'],
  },
};

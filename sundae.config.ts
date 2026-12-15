import type { SundaeConfig } from '@sundae/core/config';

// FIXME: Customize this configuration for your product
/**
 * Configuration for this deployment, read at build time by every client.
 *
 * `apps` lists the product apps the build ships: an installed package that is
 * not listed here does not run. Changing it takes a rebuild.
 */
export const sundaeConfig: SundaeConfig = {
  name: 'Nextjs Starter',
  i18n: {
    locales: ['en', 'fr'],
    defaultLocale: 'en',
  },
  apps: ['counter'],
};

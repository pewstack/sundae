import { sundaeConfig } from '@sundae/config';
import type { LocalePrefixMode } from 'next-intl/routing';
import { defineRouting } from 'next-intl/routing';

/** Locale prefix strategy for next-intl routing. */
const localePrefix: LocalePrefixMode = 'as-needed';

export const routing = defineRouting({
  locales: sundaeConfig.i18n.locales,
  localePrefix,
  defaultLocale: sundaeConfig.i18n.defaultLocale,
});

import { AppConfig } from '@sundae/core/config';
import type { LocalePrefixMode } from 'next-intl/routing';
import { defineRouting } from 'next-intl/routing';

/** Locale prefix strategy for next-intl routing. */
const localePrefix: LocalePrefixMode = 'as-needed';

export const routing = defineRouting({
  locales: AppConfig.i18n.locales,
  localePrefix,
  defaultLocale: AppConfig.i18n.defaultLocale,
});

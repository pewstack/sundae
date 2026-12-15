import type { Messages } from '@sundae/core/locales';
import type { routing } from '@/libs/I18nRouting';

declare module 'next-intl' {
  // oxlint-disable-next-line typescript/consistent-type-definitions
  interface AppConfig {
    Locale: (typeof routing.locales)[number];
    Messages: Messages;
  }
}

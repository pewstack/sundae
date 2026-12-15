import type { Messages as CounterMessages } from '@sundae/app-counter/locales';
import type { Messages as CoreMessages } from '@sundae/core/locales';
import type { routing } from '@/libs/I18nRouting';

declare module 'next-intl' {
  // oxlint-disable-next-line typescript/consistent-type-definitions
  interface AppConfig {
    Locale: (typeof routing.locales)[number];
    // One member per installed app package, mirroring the merge in `I18n.ts`
    Messages: CoreMessages & CounterMessages;
  }
}

import type { Messages as ChurchesMessages } from '@sundae/app-churches/locales';
import type { Messages as CounterMessages } from '@sundae/app-counter/locales';
import type { Messages as McpMessages } from '@sundae/app-mcp/locales';
import type { Messages as OrganizationsMessages } from '@sundae/app-organizations/locales';
import type { Messages as PlannerMessages } from '@sundae/app-planner/locales';
import type { Messages as SongsMessages } from '@sundae/app-songs/locales';
import type { Messages as UsersMessages } from '@sundae/app-users/locales';
import type { routing } from '@/libs/I18nRouting';
import type { Messages as ShellMessages } from '@/locales';

declare module 'next-intl' {
  // oxlint-disable-next-line typescript/consistent-type-definitions
  interface AppConfig {
    Locale: (typeof routing.locales)[number];
    // One member per installed app package, mirroring the merge in `I18n.ts`
    Messages: ShellMessages &
      UsersMessages &
      OrganizationsMessages &
      ChurchesMessages &
      CounterMessages &
      PlannerMessages &
      SongsMessages &
      McpMessages;
  }
}

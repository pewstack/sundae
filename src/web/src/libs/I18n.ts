import { loadMessages as loadChurchesMessages } from '@sundae/app-churches/locales';
import { loadMessages as loadCounterMessages } from '@sundae/app-counter/locales';
import { loadMessages as loadOrganizationsMessages } from '@sundae/app-organizations/locales';
import { loadMessages as loadPlannerMessages } from '@sundae/app-planner/locales';
import { loadMessages as loadSongsMessages } from '@sundae/app-songs/locales';
import { loadMessages as loadUsersMessages } from '@sundae/app-users/locales';
import { hasLocale } from 'next-intl';
import { getRequestConfig } from 'next-intl/server';
import { locale as rootParamsLocale } from 'next/root-params';
import { loadMessages as loadShellMessages } from '@/locales';
import { routing } from './I18nRouting';

export default getRequestConfig(async ({ locale: explicitLocale }) => {
  // Auth emails can originate outside the localized page tree.
  const requested = explicitLocale ?? (await rootParamsLocale());
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;

  return {
    locale,
    // Keep every namespace available to server renderers and emails. The
    // layouts decide which messages cross the client boundary.
    messages: {
      ...(await loadShellMessages(locale)),
      ...(await loadUsersMessages(locale)),
      ...(await loadOrganizationsMessages(locale)),
      ...(await loadChurchesMessages(locale)),
      ...(await loadCounterMessages(locale)),
      ...(await loadPlannerMessages(locale)),
      ...(await loadSongsMessages(locale)),
    },
  };
});

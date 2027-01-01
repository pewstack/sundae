import { loadMessages as loadChurchesMessages } from '@sundae/app-churches/locales';
import { loadMessages as loadCounterMessages } from '@sundae/app-counter/locales';
import { loadMessages as loadMcpMessages } from '@sundae/app-mcp/locales';
import { loadMessages as loadOrganizationsMessages } from '@sundae/app-organizations/locales';
import { loadMessages as loadPlannerMessages } from '@sundae/app-planner/locales';
import { loadMessages as loadSongsMessages } from '@sundae/app-songs/locales';
import { loadMessages as loadUsersMessages } from '@sundae/app-users/locales';
import { hasLocale } from 'next-intl';
import { getRequestConfig } from 'next-intl/server';
import { locale as rootParamsLocale } from 'next/root-params';
import { loadMessages as loadShellMessages } from '@/locales';
import { routing } from './I18nRouting';

/**
 * Merges the catalogues of the shell and every installed app.
 *
 * The shell owns its chrome and every installed app contributes its own
 * namespaces. A disabled app costs only its catalogue, because nothing
 * renders the components that read it.
 * @param locale - Locale to load.
 * @returns Every message this client can translate.
 */
export const loadAllMessages = async (locale: string) => ({
  ...(await loadShellMessages(locale)),
  ...(await loadUsersMessages(locale)),
  ...(await loadOrganizationsMessages(locale)),
  ...(await loadChurchesMessages(locale)),
  ...(await loadCounterMessages(locale)),
  ...(await loadMcpMessages(locale)),
  ...(await loadPlannerMessages(locale)),
  ...(await loadSongsMessages(locale)),
});

export default getRequestConfig(async () => {
  // Typically corresponds to the `[locale]` segment
  const requested = await rootParamsLocale();
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;

  return { locale, messages: await loadAllMessages(locale) };
});

import { loadMessages as loadCounterMessages } from '@sundae/app-counter/locales';
import { loadMessages } from '@sundae/core/locales';
import { hasLocale } from 'next-intl';
import { getRequestConfig } from 'next-intl/server';
import { locale as rootParamsLocale } from 'next/root-params';
import { routing } from './I18nRouting';

export default getRequestConfig(async () => {
  // Typically corresponds to the `[locale]` segment
  const requested = await rootParamsLocale();
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;

  return {
    locale,
    // Every installed app contributes its own namespaces. A disabled app costs
    // only its catalogue, because nothing renders the components that read it.
    messages: {
      ...(await loadMessages(locale)),
      ...(await loadCounterMessages(locale)),
    },
  };
});

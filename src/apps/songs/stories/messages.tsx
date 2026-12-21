import type { Decorator } from '@storybook/react-vite';
import { IntlProvider } from 'use-intl';
import en from '../src/locales/en.json';
import fr from '../src/locales/fr.json';
import ru from '../src/locales/ru.json';
import sv from '../src/locales/sv.json';
import storyEn from './locales/en.json';
import storyFr from './locales/fr.json';
import storyRu from './locales/ru.json';
import storySv from './locales/sv.json';

const messages = {
  en: { ...en, ...storyEn },
  fr: { ...fr, ...storyFr },
  ru: { ...ru, ...storyRu },
  sv: { ...sv, ...storySv },
};

function storyLocale(locale: unknown) {
  return locale === 'fr' || locale === 'ru' || locale === 'sv' ? locale : 'en';
}

export function songMessages(locale?: unknown) {
  return messages[storyLocale(locale)];
}

export const withSongMessages: Decorator = (Story, context) => {
  const locale = storyLocale(context.globals.locale);
  return (
    <IntlProvider key={locale} locale={locale} messages={messages[locale]} timeZone="UTC">
      <Story />
    </IntlProvider>
  );
};

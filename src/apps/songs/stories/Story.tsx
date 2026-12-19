import type { Decorator } from '@storybook/react-vite';
import { NextIntlClientProvider } from 'next-intl';
import en from './locales/en.json';
import fr from './locales/fr.json';
import './palette.css';

const localize: Decorator = (Story, context) => {
  const locale = context.globals.locale === 'fr' ? 'fr' : 'en';
  return (
    <NextIntlClientProvider locale={locale} messages={locale === 'fr' ? fr : en} timeZone="UTC">
      <Story />
    </NextIntlClientProvider>
  );
};

export const songsPreview = {
  decorators: [localize],
  parameters: { controls: { disable: true }, surfacePalette: 'songs' },
};

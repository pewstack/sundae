import type messages from './locales/en.json';

declare module 'next-intl' {
  // oxlint-disable-next-line typescript/consistent-type-definitions
  interface AppConfig {
    Messages: typeof messages;
  }
}

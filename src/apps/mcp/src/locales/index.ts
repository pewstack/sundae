import type enMessages from './en.json';

/** Shape of this app's translation catalogue, derived from the default locale */
export type Messages = typeof enMessages;

/**
 * Loads this app's translation catalogue for a locale.
 * @param locale - The locale identifier to load messages for.
 * @returns The messages belonging to the locale.
 * @throws {Error} When no catalogue is bundled for the locale.
 */
export const loadMessages = async (locale: string): Promise<Messages> => {
  switch (locale) {
    case 'en': {
      const { default: messages } = await import('./en.json');

      return messages;
    }
    case 'fr': {
      const { default: messages } = await import('./fr.json');

      return messages;
    }
    case 'sv': {
      const { default: messages } = await import('./sv.json');

      return messages;
    }
    case 'ru': {
      const { default: messages } = await import('./ru.json');

      return messages;
    }
    default: {
      throw new Error(`No MCP connector translations bundled for locale "${locale}"`);
    }
  }
};

import { createTranslator } from 'use-intl';
import type { InboxEntry } from '../contracts';
import type enMessages from './en.json';

/** Shape of this app's translation catalogue, derived from the default locale */
export type Messages = typeof enMessages;

/**
 * Loads this app's translation catalogue for a locale.
 * @param locale The locale identifier to load messages for.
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
      throw new Error(`No planner translations bundled for locale "${locale}"`);
    }
  }
};

export async function noticeText(input: { entry: InboxEntry; locale: string; link: string }) {
  const { locale, entry, link } = input;
  const messages = await loadMessages(locale);
  const t = createTranslator({ locale, messages, namespace: 'Planner' });
  const subject = t(`notice_${entry.kind}`);
  const details = [
    entry.name,
    entry.team,
    entry.venue,
    entry.dates?.join(', '),
    entry.changes?.map((field) => t(field === 'key' ? 'song_key' : field)).join(', '),
  ]
    .filter(Boolean)
    .join(' · ');
  const duties = entry.duties
    ?.map((duty) => [t(duty.kind), duty.start, t('minutes', { count: duty.minutes })].join(' · '))
    .join('\n');
  const text = [subject, details, duties, entry.body, t('notice_link', { link })]
    .filter(Boolean)
    .join('\n\n');
  // Lock screens never show names, dates, reply status or chat content.
  return { title: t('notice_push'), subject, text };
}

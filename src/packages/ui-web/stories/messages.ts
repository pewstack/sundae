import en from './locales/en.json';
import fr from './locales/fr.json';

export function storyMessages(locale: unknown) {
  return locale === 'fr' ? fr : en;
}

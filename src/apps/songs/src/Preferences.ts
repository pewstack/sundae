import type { PreferenceEdit, Preferences } from './contracts';
import { maxCapos, maxFavorites } from './Limits';

export const defaultPreferences: Preferences = { chords: true, large: false, capos: {} };

// Keeps the most recent entries so one musician's settings stay a bounded row.
function newest<T>(entries: T[], limit: number) {
  return entries.length > limit ? entries.slice(-limit) : entries;
}

/**
 * Applies one musician's choice without replacing unrelated settings from another device.
 * @param current - Latest settings for the musician in this church.
 * @param edit - Individual setting to change.
 * @returns The updated settings.
 */
export function applyPreference(current: Preferences, edit: PreferenceEdit): Preferences {
  if (edit.setting === 'capo') {
    const others = Object.entries(current.capos).filter(([id]) => id !== edit.id);
    const capos: [string, number][] = [...others, [edit.id, edit.value]];
    return { ...current, capos: Object.fromEntries(newest(capos, maxCapos)) };
  }
  if (edit.setting === 'favorite') {
    const favorites = new Set(current.favorites);
    if (edit.value) {
      favorites.add(edit.songId);
    } else {
      favorites.delete(edit.songId);
    }
    return { ...current, favorites: newest([...favorites], maxFavorites) };
  }
  return { ...current, [edit.setting]: edit.value };
}

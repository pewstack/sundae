import type { PreferenceEdit, Preferences } from './contracts';

export const defaultPreferences: Preferences = { chords: true, large: false, capos: {} };

/**
 * Applies one musician's choice without replacing unrelated settings from another device.
 * @param current Latest settings for the musician in this church.
 * @param edit Individual setting to change.
 * @returns The updated settings.
 */
export function applyPreference(current: Preferences, edit: PreferenceEdit): Preferences {
  if (edit.setting === 'capo') {
    return { ...current, capos: { ...current.capos, [edit.id]: edit.value } };
  }
  if (edit.setting === 'favorite') {
    const favorites = new Set(current.favorites);
    if (edit.value) {
      favorites.add(edit.songId);
    } else {
      favorites.delete(edit.songId);
    }
    return { ...current, favorites: [...favorites] };
  }
  return { ...current, [edit.setting]: edit.value };
}

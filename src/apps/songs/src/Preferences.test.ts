import { describe, expect, it } from 'vitest';
import { initialFilters } from './Library';
import { maxCapos, maxFavorites } from './Limits';
import { applyPreference, defaultPreferences } from './Preferences';

function favorite(songId: string, value = true) {
  return { setting: 'favorite', songId, value } as const;
}

describe(applyPreference, () => {
  it('changes one setting and leaves the others from another device', () => {
    const chords = applyPreference(
      { ...defaultPreferences, favorites: ['dawn'] },
      { setting: 'chords', value: false },
    );

    expect(chords).toStrictEqual({ chords: false, large: false, capos: {}, favorites: ['dawn'] });
    expect(applyPreference(chords, { setting: 'capo', id: 'acoustic', value: 2 })).toMatchObject({
      capos: { acoustic: 2 },
    });
    expect(applyPreference(chords, favorite('dawn', false)).favorites).toStrictEqual([]);
  });

  it('replaces a named search and removes it without losing favorites', () => {
    const current = applyPreference(defaultPreferences, favorite('dawn'));
    const value = { name: 'Evening', search: 'song', filters: initialFilters, archived: false };
    const saved = applyPreference(current, { setting: 'search', value });
    const updated = { ...value, search: 'changed' };
    const next = applyPreference(saved, { setting: 'search', value: updated });

    expect(next.searches).toStrictEqual([updated]);
    expect(applyPreference(next, { setting: 'removeSearch', name: value.name })).toStrictEqual({
      ...current,
      searches: [],
    });
  });

  it('keeps the newest favorites once the musician passes the limit', () => {
    let preferences = defaultPreferences;
    for (let index = 0; index <= maxFavorites; index += 1) {
      preferences = applyPreference(preferences, favorite(`song-${index}`));
    }

    expect(preferences.favorites).toHaveLength(maxFavorites);
    expect(preferences.favorites?.[0]).toBe('song-1');
    expect(preferences.favorites?.at(-1)).toBe(`song-${maxFavorites}`);
  });

  it('keeps the newest capos and re-reads a capo the musician changes again', () => {
    let preferences = applyPreference(defaultPreferences, {
      setting: 'capo',
      id: 'dawn',
      value: 2,
    });
    for (let index = 0; index < maxCapos; index += 1) {
      preferences = applyPreference(preferences, {
        setting: 'capo',
        id: `arrangement-${index}`,
        value: 2,
      });
    }

    expect(Object.keys(preferences.capos)).toHaveLength(maxCapos);
    expect(preferences.capos.dawn).toBeUndefined();

    preferences = applyPreference(preferences, { setting: 'capo', id: 'dawn', value: 4 });

    expect(preferences.capos.dawn).toBe(4);
    expect(Object.keys(preferences.capos)).toHaveLength(maxCapos);
  });
});

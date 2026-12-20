import { describe, expect, it } from 'vitest';
import type { Setlist, Song } from './Library';
import { addToSet, saveRecord, setSongs } from './Library';

const song: Song = {
  id: 'song',
  title: 'Dawn',
  writer: 'Sam',
  chart: '[G]Hello',
  arrangement: 'Acoustic',
  key: 'G',
  tempo: 90,
  revision: 1,
};
const friday: Setlist = { id: 'friday', title: 'Friday', entries: [] };

describe(addToSet, () => {
  it('keeps the selected revision when the library changes', () => {
    const set = addToSet(friday, song);
    const library = saveRecord<Song>([song], {
      ...song,
      chart: '[A]Welcome',
      key: 'A',
      revision: 2,
    });
    expect(setSongs(set, library)[0]?.song).toStrictEqual(song);
    expect(library[0]?.revision).toBe(2);
    expect(friday.entries).toHaveLength(0);
  });

  it('gives each repeat its own performance key', () => {
    const set = addToSet(addToSet(friday, song), song);
    const [first, second] = set.entries;
    expect(first?.id).not.toBe(second?.id);
    if (first) {
      first.key = 'A';
    }
    expect(setSongs(set, []).map((entry) => entry.key)).toStrictEqual(['A', 'G']);
    expect(song.key).toBe('G');
  });
});

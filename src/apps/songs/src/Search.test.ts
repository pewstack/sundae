import { describe, expect, it } from 'vitest';
import { lyrics } from './Chart';
import { findSongs, highlightRange, searchNeedle, searchText } from './Search';

describe(findSongs, () => {
  const song = {
    title: 'The river',
    writer: 'Noah Ellis',
    chart: '# Verse\n[D]Cool be[A]neath [G]the willows',
  };

  it('finds a phrase spanning chords inside and between words', () => {
    expect(findSongs([song], 'beneath the')).toStrictEqual([
      { song, snippet: 'Cool beneath the willows' },
    ]);
    expect(lyrics(song.chart)).toContain('Cool beneath the willows');
  });

  it('returns an excerpt when a remembered phrase crosses a line break', () => {
    const split = { ...song, chart: '[D]Lu[A]mière,\n{c: pause}\ndans mon cœur' };

    expect(findSongs([split], 'lumiere dans mon coeur')).toStrictEqual([
      { song: split, snippet: 'Lumière, dans mon cœur' },
    ]);
  });

  it('matches titles and writers and skips section names', () => {
    expect(findSongs([song], 'river')).toHaveLength(1);
    expect(findSongs([song], 'ellis')).toHaveLength(1);
    expect(findSongs([song], 'verse')).toHaveLength(0);
  });
});

describe(highlightRange, () => {
  it('finds original offsets across punctuation, diacritics and ligatures', () => {
    const text = 'Le cœur,  inondé de lumière';
    const match = highlightRange(text, 'coeur inonde');

    expect(match && text.slice(...match)).toBe('cœur,  inondé');
    expect(highlightRange(text, 'coeurs')).toBeUndefined();
    expect(highlightRange(text, '---')).toBeUndefined();
  });

  it('matches a lyric without modifying source or matching comments and directives', () => {
    const chart = '{title: Ombre}\n{c: Chuchoter}\n[D]Lu[A]mière, <b>ô</b> [G]l’amour';
    const song = { title: 'Crépuscule', writer: 'Joël', chart };

    expect(findSongs([song], 'lumiere o lamour')).toStrictEqual([
      { song, snippet: 'Lumière, ô l’amour' },
    ]);
    expect(findSongs([song], 'JOEL')).toHaveLength(1);
    expect(findSongs([song], 'ombre')).toHaveLength(0);
    expect(findSongs([song], 'chuchoter')).toHaveLength(0);
    expect(song.chart).toBe(chart);
  });
});

describe(searchText, () => {
  const song = {
    title: 'Crépuscule',
    writer: 'Joël',
    artist: 'The Ellis Band',
    chart:
      '{title: Ombre}\n# Verse\n{c: Chuchoter}\n[D]Lu[A]mière, <b>ô</b> [G]l’amour\ndans mon cœur',
  };

  it('folds credits and lyrics and leaves out chords, directives and comments', () => {
    expect(searchText(song)).toBe(
      'crepuscule\njoel\nthe ellis band\nlumiere o lamour dans mon coeur',
    );
  });

  it('contains every phrase the search engine matches, and none it rejects', () => {
    const text = searchText(song);
    for (const query of ['Crépuscule', 'JOEL', 'ellis', 'lumiere o lamour', 'mon coeur']) {
      expect(findSongs([song], query)).toHaveLength(1);
      expect(text).toContain(searchNeedle(query));
    }
    for (const query of ['ombre', 'chuchoter', 'verse']) {
      expect(findSongs([song], query)).toHaveLength(0);
      expect(text).not.toContain(searchNeedle(query));
    }
  });

  it('keeps a phrase from matching across two credits', () => {
    expect(searchText(song)).not.toContain('joel the ellis');
  });
});

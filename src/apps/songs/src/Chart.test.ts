import { describe, expect, it } from 'vitest';
import {
  chartSections,
  findSongs,
  keys,
  lyrics,
  shapesFor,
  syllables,
  transposeChart,
} from './Chart';

describe(transposeChart, () => {
  it('moves slash bass notes and preserves chord qualities and words', () => {
    const source = '# Verse\n[G]Morning [D/F#]opens [Em7]every [Cadd9]door';
    expect(transposeChart(source, { from: 'G', to: 'A' })).toBe(
      '# Verse\n[A]Morning [E/G♯]opens [F♯m7]every [Dadd9]door',
    );
  });

  it('spells flats and accepts both forms of accidentals', () => {
    expect(transposeChart('[A] [E/G♯] [F#m7] [D]', { from: 'A', to: 'B♭' })).toBe(
      '[B♭] [F/A] [Gm7] [E♭]',
    );
    expect(transposeChart('[Bb] [F/A] [Gm7] [E♭]', { from: 'B♭', to: 'A' })).toBe(
      '[A] [E/G♯] [F♯m7] [D]',
    );
  });

  it('keeps the original spelling at the saved key', () => {
    const source = '[D/F#]Here [C/G]now';
    expect(transposeChart(source, { from: 'G', to: 'G' })).toBe(source);
  });

  it.each(keys)('transposes every tonic to %s', (to) => {
    for (const from of keys) {
      expect(transposeChart(`[${from}maj7]`, { from, to })).toBe(`[${to}maj7]`);
    }
  });
});

describe(shapesFor, () => {
  it('lowers chord shapes by the capo interval across the octave', () => {
    expect(shapesFor('A', 2)).toBe('G');
    expect(shapesFor('C', 2)).toBe('B♭');
    expect(shapesFor('E♭', 0)).toBe('E♭');
  });
});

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

  it('matches titles and writers and skips section names', () => {
    expect(findSongs([song], 'river')).toHaveLength(1);
    expect(findSongs([song], 'ellis')).toHaveLength(1);
    expect(findSongs([song], 'verse')).toHaveLength(0);
  });
});

describe(syllables, () => {
  it('attaches chords to syllables and keeps standalone chords', () => {
    expect(syllables('be[A]neath[G]')).toStrictEqual([
      { symbol: '', text: 'be', offset: 0 },
      { symbol: 'A', text: 'neath', offset: 1 },
      { symbol: 'G', text: '', offset: 3 },
    ]);
  });
});

describe(chartSections, () => {
  it('distinguishes repeated sections by their position', () => {
    expect(chartSections('Intro\n# Chorus\nOnce\n# Chorus\nTwice')).toStrictEqual([
      { title: '', lines: ['Intro'], position: 0 },
      { title: 'Chorus', lines: ['Once'], position: 1 },
      { title: 'Chorus', lines: ['Twice'], position: 2 },
    ]);
  });
});

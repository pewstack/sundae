import { describe, expect, it } from 'vitest';
import {
  chartSections,
  findSongs,
  highlightRange,
  isChord,
  keys,
  lyrics,
  plainText,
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

  it('updates key directives and protects comments, unknown directives and literal words', () => {
    const source =
      '{key: G}\r\n# [A] note\r\n{comment: [D]}\r\n{x_new: [C]}\r\n[Bridge] [D7sus4/F#]go\r\n{key: Am}';
    expect(transposeChart(source, { from: 'G', to: 'A' })).toBe(
      '{key: A}\r\n# [A] note\r\n{comment: [D]}\r\n{x_new: [C]}\r\n[Bridge] [E7sus4/G♯]go\r\n{key: Bm}',
    );
  });

  it('changes the key value without altering the spelling of the directive name', () => {
    expect(transposeChart('{KEY: E}\n[E]Here', { from: 'E', to: 'G' })).toBe('{KEY: G}\n[G]Here');
  });

  it.each(['tab', 'grid', 'abc', 'ly', 'lilypond', 'svg', 'textblock'])(
    'preserves %s source and transposes chords and keys around it',
    (kind) => {
      const block = `{start_of_${kind}}\nK:G\r\n[CEG]2 [G] [D]  \r{key: G}\n{end_of_${kind}}`;
      const source = `{key: G}\n[G]Morning\n${block}\r\n{key: D}\n[D]Night\n`;
      expect(transposeChart(source, { from: 'G', to: 'A' })).toBe(
        `{key: A}\n[A]Morning\n${block}\r\n{key: E}\n[E]Night\n`,
      );
    },
  );

  it('recognizes tab and grid aliases and resumes at each matching end', () => {
    const tab = '  {SOT: Intro}\r\n[D/F#]\r\n{eot}';
    const grid = '{start_of_grid}\n{meta: key G}\n[G]\n{eog}';
    const source = `${tab}\n{sov}\n[G]Morning\n{eov}\n${grid}\n{key: G}\n[D]Night`;
    expect(transposeChart(source, { from: 'G', to: 'A' })).toBe(
      `${tab}\n{sov}\n[A]Morning\n{eov}\n${grid}\n{key: A}\n[E]Night`,
    );
  });

  it('protects unterminated source through unrelated end directives', () => {
    const source = '{sog}\n[G]\n{eot}\n{key: G}\n[D]';
    expect(transposeChart(source, { from: 'G', to: 'A' })).toBe(source);
  });

  it('keeps minor chord quality, extensions and bass notes across a key change', () => {
    expect(transposeChart('[Em7] [B7/D#] [C(add9)] [Am6/9]', { from: 'Em', to: 'Fm' })).toBe(
      '[Fm7] [C7/E] [D♭(add9)] [B♭m6/9]',
    );
  });

  it.each(keys)('transposes every tonic in the same mode to %s', (to) => {
    for (const from of keys.filter((key) => key.endsWith('m') === to.endsWith('m'))) {
      expect(transposeChart(`[${from}maj7]`, { from, to })).toBe(`[${to}maj7]`);
    }
  });
});

describe(shapesFor, () => {
  it('lowers chord shapes by the capo interval across the octave', () => {
    expect(shapesFor('A', 2)).toBe('G');
    expect(shapesFor('C', 2)).toBe('B♭');
    expect(shapesFor('E♭', 0)).toBe('E♭');
    expect(shapesFor('F♯m', 2)).toBe('Em');
    expect(shapesFor('G♭', 0)).toBe('G♭');
  });
});

describe(plainText, () => {
  it('removes inline formatting without changing chords or literal text', () => {
    expect(plainText('2 < 3 & <span color="red">[D]Lu<B>mière</B></span> <b-side>')).toBe(
      '2 < 3 & [D]Lumière <b-side>',
    );
  });

  it('preserves tag fragments around nested formatting', () => {
    expect(plainText('<scr<b>ipt> and <<i>script>')).toBe('<scr<b>ipt> and <<i>script>');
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

describe(isChord, () => {
  it('distinguishes chord symbols from literal text', () => {
    expect(isChord('Dsus4/F♯')).toBeTruthy();
    expect(isChord('A♭m7(b5)')).toBeTruthy();
    expect(isChord('C][D')).toBeFalsy();
    expect(isChord('Bridge')).toBeFalsy();
  });
});

describe(highlightRange, () => {
  it('finds original offsets across punctuation, diacritics and ligatures', () => {
    const text = 'Le cœur,  inondé de lumière';
    const match = highlightRange(text, 'coeur inonde');
    expect(match && text.slice(...match)).toBe('cœur,  inondé');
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

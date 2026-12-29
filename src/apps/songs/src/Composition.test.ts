import { describe, expect, it } from 'vitest';
import { chartMetadata } from './ChartFile';
import {
  changeLyric,
  palette,
  pasteLines,
  placeChord,
  readLine,
  replaceLyrics,
  setTags,
  splitLine,
  writeLine,
} from './Composition';

describe(palette, () => {
  it('spells major and minor chord shortcuts in the selected key', () => {
    expect(palette('G')).toStrictEqual(['G', 'Am', 'Bm', 'C', 'D', 'Em', 'F♯dim']);
    expect(palette('Gm')).toStrictEqual(['Gm', 'Adim', 'B♭', 'Cm', 'Dm', 'E♭', 'F']);
  });
});

describe(setTags, () => {
  it('updates the chart tags without changing unrelated directives', () => {
    const source = '{artist: Jo}\r\n{keywords: Morning, Song}\r\n[G]Sing';
    const updated = setTags(source, ['Morning', 'Light']);

    expect(updated).toBe('{tags: Morning, Light}\r\n{artist: Jo}\r\n[G]Sing');
    expect(setTags(updated, [])).toBe('{artist: Jo}\r\n[G]Sing');
  });

  it('keeps every tag across repeated tags and keywords when adding another', () => {
    const source = '{tags: Morning}\r{meta: keywords Faith, Morning}\r{tags: Night}\r[G]Sing';
    const { tags } = chartMetadata(source);

    expect(setTags(source, [...tags, 'Joy'])).toBe('{tags: Morning, Faith, Night, Joy}\r[G]Sing');
  });
});

describe(placeChord, () => {
  it('inserts, replaces and removes chords at a syllable', () => {
    const line = placeChord({ line: '[Em7]Sunlight', at: 3, symbol: 'D/F♯' });

    expect(line).toBe('[Em7]Sun[D/F♯]light');
    expect(placeChord({ line, at: 3, symbol: 'A' })).toBe('[Em7]Sun[A]light');
    expect(placeChord({ line, at: 3, symbol: '' })).toBe('[Em7]Sunlight');
  });

  it('retains literal bracketed words and adjacent chords', () => {
    const source = '[D][A]Sing [Again] [G]';
    const { text, notes } = readLine(source);

    expect(text).toBe('Sing [Again] ');
    expect(writeLine(text, notes)).toBe(source);
    expect(placeChord({ line: source, at: 0, index: 0, symbol: 'Em' })).toBe(
      '[Em][A]Sing [Again] [G]',
    );
  });
});

describe(changeLyric, () => {
  it('keeps chords on their syllables when lyrics change before them', () => {
    const line = '[G]Morning [D]comes';

    expect(changeLyric({ line, value: 'Morning soon comes', caret: 13 })).toBe(
      '[G]Morning soon [D]comes',
    );
    expect(changeLyric({ line, value: 'Morn comes', caret: 4 })).toBe('[G]Morn [D]comes');
  });

  it('keeps an initial chord above the first typed character', () => {
    expect(changeLyric({ line: '[G]', value: 'A', caret: 1 })).toBe('[G]A');
  });
});

describe(splitLine, () => {
  it('moves a chord at the split to the following line', () => {
    expect(splitLine('[G]Let [D]go', 4)).toStrictEqual(['[G]Let ', '[D]go']);
  });
});

describe(pasteLines, () => {
  it('keeps an existing chord above pasted lyrics', () => {
    expect(pasteLines({ line: '[G]', start: 0, end: 0, paste: 'Morning' }).inserted).toStrictEqual([
      '[G]Morning',
    ]);
  });

  it('replaces a selection with multiple chart lines and returns the lyric caret', () => {
    expect(
      pasteLines({ line: '[C]One two [D]three', start: 4, end: 8, paste: '[G]new\r\n[A]next ' }),
    ).toStrictEqual({
      inserted: ['[C]One [G]new', '[A]next [D]three'],
      caret: 5,
    });
  });
});

describe(replaceLyrics, () => {
  it('clears the words and empty rows without deleting chords or performance cues', () => {
    const lines = ['[G]First', '', '{ci: Pause}', '[D]Last [A]word', '{c: End}'];

    expect(replaceLyrics(lines, [''])).toStrictEqual(['[G]', '{ci: Pause}', '[D][A]', '{c: End}']);
  });

  it('uses pasted chords and places additional rows before trailing directives', () => {
    const lines = ['[G]First', '{x_note: 1}', '[D]Last', '{c: End}'];

    expect(replaceLyrics(lines, ['[C]One', '{c: Soft}', 'Two', 'Three'])).toStrictEqual([
      '[C]One',
      '{x_note: 1}',
      '{c: Soft}',
      '[D]Two',
      'Three',
      '{c: End}',
    ]);
  });
});

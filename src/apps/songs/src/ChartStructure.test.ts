import { describe, expect, it } from 'vitest';
import { createSection, lyricRows, readStructure, writeStructure } from './ChartStructure';
import { chartSections } from './ChordPro';

const labels = { first: 'Verse 1', verse: 'Verse', chorus: 'Chorus', bridge: 'Bridge' };

describe(readStructure, () => {
  it('starts a new score with a ChordPro verse', () => {
    const score = readStructure('', labels);

    expect(score && writeStructure(score)).toBe('{start_of_verse: Verse 1}\n\n{end_of_verse}');
  });

  it('preserves legacy headings, whitespace and chord spelling across section moves', () => {
    const source =
      '{title: Dawn}\r\n{custom: 2}\r\n# Intro\r\n[F#]  [G]\r\n\r\n# Verse 1\r\n[Bm]Morning';
    const score = readStructure(source, labels);

    expect(score && writeStructure(score)).toBe(source);
    expect(score && writeStructure({ ...score, sections: score.sections.toReversed() })).toBe(
      '{title: Dawn}\r\n{custom: 2}\r\n# Verse 1\r\n[Bm]Morning\r\n# Intro\r\n[F#]  [G]\r\n',
    );
  });

  it('round-trips aliases, instructions, custom directives and linked choruses', () => {
    const source = [
      '{t: Dawn}',
      '{meta: key D}',
      '',
      '{start_of_verse label="Verse A"}',
      '# Keep this note',
      '{ci: Softly}',
      '[D/F#]Light',
      '{x_future: 42}',
      '{end_of_verse}',
      '',
      '{soc}',
      '[G]Rise',
      '{eoc}',
      '{sob}',
      'Stay',
      '{eob}',
      '{chorus: label="Final"}',
      '',
    ].join('\r\n');
    const score = readStructure(source, labels);

    expect(score?.sections.map((section) => section.title)).toStrictEqual([
      'Verse A',
      'Chorus',
      'Bridge',
      'Final',
    ]);
    expect(score?.sections[3]?.repeatOf).toBe(1);
    expect(score && writeStructure(score)).toBe(source);

    const verse = score?.sections[0];
    if (!score || !verse) {
      throw new Error('Missing verse');
    }
    const { rows } = lyricRows(verse.lines);

    expect(rows).toStrictEqual([{ line: '[D/F#]Light', index: 2, cues: ['Softly'] }]);

    verse.lines[2] = '[D/F#]Daylight';

    expect(writeStructure(score)).toBe(source.replace('Light', 'Daylight'));
  });

  it('keeps plain lyrics unwrapped and permits new labeled sections', () => {
    const score = readStructure('[G]Sing', labels);
    score?.sections.push(createSection('pre_chorus', 'Pre-chorus'));

    expect(score && writeStructure(score)).toBe(
      '[G]Sing\n{start_of_pre_chorus: Pre-chorus}\n\n{end_of_pre_chorus}',
    );
  });

  it('keeps the original CRLF blank line before an appended chorus repeat', () => {
    const source = '{soc}\r\n[G]Rise\r\n{eoc}\r\n{chorus: Final}\r\n';
    const score = readStructure(source, labels);
    score?.sections.push({ title: 'Chorus', start: '{chorus}', lines: [] });

    expect(score && writeStructure(score)).toBe(`${source}\r\n{chorus}`);
  });

  it('keeps duplicates of an unmarked verse separate when reopening', () => {
    const score = readStructure('[G]Sing', labels);
    if (!score) {
      throw new Error('Missing chart');
    }
    const duplicate = writeStructure({
      ...score,
      sections: [...score.sections, ...score.sections],
    });

    expect(
      readStructure(duplicate, labels)?.sections.map((section) => section.lines),
    ).toStrictEqual([['[G]Sing'], ['[G]Sing']]);
  });

  it('links a chorus recall to the last preceding definition', () => {
    const chart = '{soc}\nOne\n{eoc}\n{chorus}\n{soc}\nTwo\n{eoc}\n{chorus}';
    const score = readStructure(chart, labels);

    expect(score?.sections.map((section) => section.repeatOf)).toStrictEqual([
      undefined,
      0,
      undefined,
      2,
    ]);
    expect(chartSections(chart).map((section) => section.lines)).toStrictEqual([
      ['One'],
      ['One'],
      ['Two'],
      ['Two'],
    ]);
  });

  it('leaves mismatched, nested and non-lyric blocks in the source editor', () => {
    for (const chart of [
      '{sov}\n[D]Rise\n{eoc}',
      '{soc}\n{sob}\n{eob}\n{eoc}',
      '{start_of_verse}\nLine',
      '{eoc}',
      '{sot}\ntab\n{eot}',
      '{start_of_grid}\n| G | C |\n{end_of_grid}',
    ]) {
      expect(readStructure(chart, labels)).toBeUndefined();
    }
  });
});

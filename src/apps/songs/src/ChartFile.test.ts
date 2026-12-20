import { describe, expect, it } from 'vitest';
import { chartMetadata, exportChordPro, unknownChords, writeMetadata } from './ChartFile';
import { finishedEdit, importChart, newEdit } from './Editing';

const source = [
  '{title: Aube}',
  '{subtitle: Chœur}',
  '{artist: Duo}',
  '{composer: Joël}',
  '{lyricist: Anne}',
  '{key: D}',
  '{time: 6/8}',
  '{tempo: 96}',
  '{copyright: Original}',
  '{language: fr}',
  '{source: Manuscrit}',
  '{capo: 2}',
  '# Note',
  '{soc}',
  '{c: Doucement}',
  '[D]Lu[A]mière',
  '{x_foo: [G]}',
  '{eoc}',
  '',
].join('\r\n');
const initial = newEdit({ defaultName: 'Acoustic', draft: false });
const song = finishedEdit(importChart(initial, source));

describe(chartMetadata, () => {
  it('prefills the original key, writers, credits and timing without transposing the source', () => {
    expect(song).toMatchObject({
      key: 'D',
      tempo: 96,
      meter: '6/8',
      writer: 'Joël, Anne',
      artist: 'Duo',
      title: 'Aube',
      arrangement: 'Chœur',
      language: 'fr',
      source: 'Manuscrit',
      credits: 'Original',
      chart: source,
    });
    expect(chartMetadata(source).capo).toBe('2');
  });

  it('reads duration and distinct tags from imported chart metadata', () => {
    expect(chartMetadata('{duration: 3:28}\n{meta: tags Morning, Hope, Morning, }')).toMatchObject({
      duration: '3:28',
      tags: ['Morning', 'Hope'],
    });
  });

  it('flags unsupported keys and ignores tempo outside the editor range', () => {
    expect(chartMetadata('{meta: key H}\n{tempo: 1000}')).toMatchObject({
      unsupportedKey: 'H',
      fields: {},
    });
    expect(chartMetadata('{key: C#m}').fields.key).toBe('C♯m');
  });
});

describe(unknownChords, () => {
  it('flags unrecognized symbols but ignores directives and comments', () => {
    expect(unknownChords('{c: [Intro]}\n# [Turn]\n[C]Hello [H7] [H7] [D/F#]')).toStrictEqual([
      '[H7]',
    ]);
  });
});

describe(writeMetadata, () => {
  it('changes existing metadata without inserting headers or replacing later key changes', () => {
    const chart = '{t: Dawn}\n{key: G}\n{custom: a}\n[G]Sing\n{key: A}';
    expect(writeMetadata(chart, { title: 'Light', key: 'D', artist: 'Sam' }).source).toBe(
      '{t: Light}\n{key: D}\n{custom: a}\n[G]Sing\n{key: A}',
    );
  });
});

describe(exportChordPro, () => {
  it('round-trips an imported chart including unfamiliar directives and line endings', () => {
    expect(exportChordPro(song)).toBe(source);
  });

  it('exports edited words and metadata without rewriting annotations or later key changes', () => {
    const edited = {
      ...song,
      title: 'Soir',
      key: 'E' as const,
      chart: `${source.replace('mière', 'ne')}{key: A}`,
    };
    expect(exportChordPro(edited)).toBe(
      `${source
        .replace('Aube', 'Soir')
        .replace('key: D', 'key: E')
        .replace('mière', 'ne')}{key: A}`,
    );
    expect(exportChordPro({ ...song, chart: '[D]Lumière' })).toContain('{title: Aube}\n');
  });
});

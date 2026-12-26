import { describe, expect, it } from 'vitest';
import { chartMetadata, exportChordPro, unknownChords, writeMetadata } from './ChartFile';
import { finishedEdit, importChart, newEdit } from './Editing';
import { maxCreditsLength, maxDetailLength, maxMeterLength } from './Limits';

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
  '{ccli: 000123}',
  '{capo: 2}',
  '# Note',
  '{soc}',
  '{c: Doucement}',
  '[D]Lu[A]mière',
  '{x_foo: [G]}',
  '{eoc}',
  '',
].join('\r\n');
const initial = newEdit({ defaultName: 'Acoustic' });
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
      ccli: '000123',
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
    const updated = writeMetadata({ chart, song: { title: 'Light', key: 'D', artist: 'Sam' } });

    expect(updated.source).toBe('{t: Light}\n{key: D}\n{custom: a}\n[G]Sing\n{key: A}');
  });

  it('replaces all writer roles when the combined credit changes', () => {
    const chart = '{writer: Jo}\r\n{meta: author Sam}\r\n{c: Slow}\r\n{lyricist: Anne}\r\n[G]Sing';
    const changed = writeMetadata({ chart, song: { writer: 'Jo' }, edited: true }).source;

    expect(changed).toBe('{writer: Jo}\r\n{c: Slow}\r\n[G]Sing');
    expect(chartMetadata(changed).fields.writer).toBe('Jo');
    expect(writeMetadata({ chart, song: { writer: '' }, edited: true }).source).toBe(
      '{c: Slow}\r\n[G]Sing',
    );
  });

  it('lets an explicit edit replace a credit too long to prefill', () => {
    const chart = `{copyright: ${'c'.repeat(maxCreditsLength + 1)}}\n[G]Sing`;
    const updated = writeMetadata({ chart, song: { credits: 'New credit' }, edited: true });

    expect(updated.source).toBe('{copyright: New credit}\n[G]Sing');
  });
});

describe(exportChordPro, () => {
  it('round-trips an imported chart including unfamiliar directives and line endings', () => {
    expect(exportChordPro(song)).toBe(source);
  });

  it('keeps oversized imported metadata instead of exporting blank fields or defaults', () => {
    const long = 'a'.repeat(maxDetailLength + 1);
    const chart = [
      `{artist: ${long}}`,
      `{subtitle: ${long}}`,
      `{copyright: ${'c'.repeat(maxCreditsLength + 1)}}`,
      `{time: ${'t'.repeat(maxMeterLength + 1)}}`,
      `{composer: ${'j'.repeat(maxDetailLength)}}`,
      '{lyricist: Anne}',
      '[G]Sing',
    ].join('\n');
    const imported = finishedEdit(importChart(initial, chart));

    expect(imported).toMatchObject({ artist: '', writer: '', credits: '', meter: '4/4' });
    expect(exportChordPro(imported)).toContain(chart);
  });

  it('exports only the updated writers after a shared credit changes', () => {
    const edited = exportChordPro({ ...song, writer: 'Sam' });

    expect(chartMetadata(edited).fields.writer).toBe('Sam');
    expect(edited).toBe(source.replace('{composer: Joël}\r\n{lyricist: Anne}', '{composer: Sam}'));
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

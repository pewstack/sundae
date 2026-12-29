import { describe, expect, it } from 'vitest';
import { transposeChart } from './Chart';
import { readStructure, writeStructure } from './ChartStructure';
import { chartSections } from './ChordPro';
import { customizeSection, editSections } from './SectionEdits';

const labels = { first: 'Verse 1', verse: 'Verse', chorus: 'Chorus', bridge: 'Bridge' };

function customize(chart: string, change: { title: string; color?: string; index?: number }) {
  const score = readStructure(chart, labels);
  const index = change.index ?? 0;
  const section = score?.sections[index];
  const next = section && customizeSection(section, change);
  if (!score || !next) {
    throw new Error('Expected an editable section');
  }
  return writeStructure({ ...score, sections: score.sections.with(index, next) });
}

describe(customizeSection, () => {
  it('adds a label without replacing attributes on an imported chorus', () => {
    const source = '{soc id="A" align="left"}\n[G]Sing\n{eoc}\n{chorus}';
    const chart = customize(source, { title: 'Refrain' });

    expect(chart).toBe('{soc id="A" align="left" label="Refrain"}\n[G]Sing\n{eoc}\n{chorus}');
    expect(chartSections(chart).map((part) => part.title)).toStrictEqual(['Refrain', 'Refrain']);
  });

  it.each(['"Old"', "'Old'", 'Old'])(
    'replaces label=%s in place and retains an unlabeled repeat',
    (label) => {
      const source = `{soc:label=${label}}\n[G]Sing\n{eoc}\n{chorus}`;
      const title = 'Sing "again"';
      const chart = customize(source, { title });

      expect(chartSections(chart).map((part) => part.title)).toStrictEqual([title, title]);
      expect(chart).toBe(source.replace(label, '"Sing \\"again\\""'));
    },
  );

  it('keeps aliases, attributes, cues, whitespace and chord spelling around a new label', () => {
    const source = [
      '{t: Dawn}',
      '  {soc id="A" label="Old" align="left"}',
      '{ci: Gently}',
      '[D/F#]Daybreak',
      '{x_future: 42}',
      '{eoc}',
      '',
      '{chorus}',
      '{chorus: Final}',
    ].join('\r\n');
    const chart = customize(source, { title: "  Sing 'again'  ", color: '#47a3c2' });

    expect(chart).toBe(
      source.replace('  {soc', '#sundae-color: #47a3c2\r\n  {soc').replace('Old', "Sing 'again'"),
    );
    expect(readStructure(chart, labels)?.sections).toMatchObject([
      {
        title: "Sing 'again'",
        color: '#47a3c2',
        lines: ['{ci: Gently}', '[D/F#]Daybreak', '{x_future: 42}'],
      },
      { title: "Sing 'again'", repeatOf: 0 },
      { title: 'Final', repeatOf: 0 },
    ]);
    expect(chartSections(chart)).toMatchObject([
      { title: "Sing 'again'", color: '#47a3c2' },
      { title: "Sing 'again'", color: '#47a3c2' },
      { title: 'Final', color: '#47a3c2' },
    ]);
  });

  it('overrides a repeat without copying lyrics or breaking its link', () => {
    const source = '{soc}\n[C]Sing\n{eoc}\n{chorus}';
    const original = customize(source, { title: 'Refrain', color: '#112233' });
    const chart = customize(original, { index: 1, title: 'Coda', color: '#445566' });

    expect(readStructure(chart, labels)?.sections[1]).toMatchObject({
      start: '{chorus: Coda}',
      repeatOf: 0,
      lines: [],
    });
    expect(chartSections(transposeChart(chart, { from: 'C', to: 'D' }))).toMatchObject([
      { title: 'Refrain', color: '#112233', lines: ['[D]Sing'] },
      { title: 'Coda', color: '#445566', lines: ['[D]Sing'] },
    ]);

    const reset = customize(chart, { index: 1, title: 'Coda' });

    expect(chartSections(reset)[1]?.color).toBe('#112233');
  });

  it('moves a colored heading with its section and leaves the key change in place', () => {
    const source = '{sov}\n[C]Light\n{eov}\n{key: D}\n# Bridge\n[D]Rise';
    const chart = customize(source, { index: 1, title: 'Turn', color: '#ff00dd' });
    const score = readStructure(chart, labels);
    const moved = score && editSections(score.sections, { type: 'move', index: 1, to: 0 });
    if (!score || !moved || 'blocked' in moved) {
      throw new Error('Expected a movable section');
    }

    expect(writeStructure({ ...score, sections: moved.sections })).toBe(
      '{key: D}\n#sundae-color: #ff00dd\n# Turn\n[D]Rise\n{sov}\n[C]Light\n{eov}',
    );
  });

  it('keeps plain lyrics intact when naming an unmarked section', () => {
    const chart = customize('[G]Sing', { title: 'Response', color: '#876abc' });

    expect(chartSections(chart)).toMatchObject([
      { title: 'Response', color: '#876abc', lines: ['[G]Sing'] },
    ]);
  });

  it('rejects empty names and directive injection', () => {
    const section = { title: 'Verse', lines: ['[C]Day'] };
    for (const title of ['  ', 'Name}\n{chorus', '{chorus}', 'Line\rBreak']) {
      expect(customizeSection(section, { title })).toBeUndefined();
    }
  });

  it('ignores malformed and unrelated color comments without discarding them', () => {
    const chart = '#sundae-color: red\n# Intro\n#sundae-color: #102030\n[G]Light';
    const score = readStructure(chart, labels);

    expect(score && writeStructure(score)).toBe(chart);
    expect(chartSections(chart)).toStrictEqual([
      { title: 'Intro', lines: ['[G]Light'], position: 0 },
    ]);
  });
});

import { describe, expect, it } from 'vitest';
import { createSection, readStructure, writeStructure } from './ChartStructure';
import { chartSections } from './ChordPro';
import { editSections } from './SectionEdits';
import type { SectionEdit } from './SectionEdits';

const labels = { first: 'Verse 1', verse: 'Verse', chorus: 'Chorus', bridge: 'Bridge' };
const dawn = '{t: Dawn}\n{soc: A}\nOne\n{eoc}\n{chorus: Final A}\n{soc: B}\nTwo\n{eoc}';

function score(source: string) {
  const result = readStructure(source, labels);
  if (!result) {
    throw new Error('Missing chart');
  }
  return result;
}

function apply(source: string, edit: SectionEdit) {
  const chart = score(source);
  const result = editSections(chart.sections, edit);
  if (!result || 'blocked' in result) {
    throw new Error('Expected an allowed edit');
  }
  return writeStructure({ ...chart, sections: result.sections });
}

describe(editSections, () => {
  describe('lines outside section markers', () => {
    const header = '{key: G}';
    const verse = '{sov}\n[G]Light\n{eov}';
    const change = '{key: D}\n{x_custom: Choir only}';
    const chorus = '{soc}\n[D]Rise\n{eoc}';
    const source = [header, verse, change, chorus].join('\n');

    it('keeps the key change before the chorus when deleting the verse', () => {
      expect(apply(source, { type: 'delete', index: 0 })).toBe([header, change, chorus].join('\n'));
    });

    it('copies only the selected block on either side of a key change', () => {
      expect(apply(source, { type: 'duplicate', index: 0 })).toBe(
        [header, verse, verse, change, chorus].join('\n'),
      );
      expect(apply(source, { type: 'duplicate', index: 1 })).toBe(
        [header, verse, change, chorus, chorus].join('\n'),
      );
    });

    it('keeps directives before the chorus and its repeat when moving the verse', () => {
      const repeat = '\n{x_repeat: Twice}\n{chorus}';
      const moved = apply(source + repeat, { type: 'move', index: 0, to: 2 });

      expect(moved).toBe([header, change, chorus + repeat, verse].join('\n'));
      expect(score(moved).sections[1]?.repeatOf).toBe(0);
    });

    it('retains both surrounding gaps when deleting a section before a linked chorus', () => {
      const bridge = '{sob}\nStay\n{eob}';
      const gap = '\n#note\n{x_custom: Solo}';
      const chart = [header, verse, gap, bridge, change, chorus, '{chorus}'].join('\n');

      expect(apply(chart, { type: 'delete', index: 1 })).toBe(
        [header, verse, gap, change, chorus, '{chorus}'].join('\n'),
      );
    });

    it('preserves trailing directives and CRLF endings across edits to the final section', () => {
      const footer = '{x_end: Fine}\n\n';
      const chart = (body: string) => `${body}\n${footer}`.replaceAll('\n', '\r\n');

      expect(apply(chart(source), { type: 'delete', index: 1 })).toBe(
        chart([header, verse, change].join('\n')),
      );
      expect(apply(chart(source), { type: 'duplicate', index: 1 })).toBe(
        chart([source, chorus].join('\n')),
      );
      expect(apply(chart(source), { type: 'move', index: 1, to: 0 })).toBe(
        chart([header, change, chorus, verse].join('\n')),
      );
    });
  });

  it('rejects moving a repeat across a chorus in either direction', () => {
    const chart = score(dawn);
    for (const to of [0, 2]) {
      expect(editSections(chart.sections, { type: 'move', index: 1, to })).toStrictEqual({
        blocked: 'Final A',
      });
    }

    expect(writeStructure(chart)).toBe(dawn);
  });

  it('rejects moving, deleting or copying a definition that would change a repeat', () => {
    const { sections } = score(dawn);
    const blocked = { blocked: 'Final A' };

    expect(editSections(sections, { type: 'move', index: 2, to: 1 })).toStrictEqual(blocked);
    expect(editSections(sections, { type: 'move', index: 0, to: 2 })).toStrictEqual(blocked);
    expect(editSections(sections, { type: 'delete', index: 0 })).toStrictEqual(blocked);
    expect(editSections(sections, { type: 'duplicate', index: 0 })).toStrictEqual(blocked);
  });

  it('distinguishes identical definitions when deleting the second chorus', () => {
    const chorus = '{soc}\nOne\n{eoc}\n';
    const { sections } = score(`${chorus}${chorus}{chorus}`);

    expect(editSections(sections, { type: 'delete', index: 1 })).toStrictEqual({
      blocked: 'Chorus',
    });
  });

  it('updates both chorus indexes when a verse moves past two groups of repeats', () => {
    const source = `${dawn.replace('{t: Dawn}', '{sov}\nIntro\n{eov}')}\n{chorus}`;
    const { sections } = score(source);
    const moved = editSections(sections, { type: 'move', index: 0, to: 4 });

    expect(moved).toMatchObject({
      active: 4,
      sections: [
        { title: 'A' },
        { repeatOf: 0 },
        { title: 'B' },
        { repeatOf: 2 },
        { lines: ['Intro'] },
      ],
    });
    expect(sections[2]?.repeatOf).toBe(1);
    expect(sections[4]?.repeatOf).toBe(3);
  });

  it('rejects changing the source to a bridge or an intervening verse to a chorus', () => {
    const { sections } = score('{soc}\nOne\n{eoc}\n{sov}\nTwo\n{eov}\n{chorus}');

    expect(
      editSections(sections, {
        type: 'rename',
        index: 0,
        replacement: createSection('bridge', 'Bridge'),
      }),
    ).toStrictEqual({ blocked: 'Chorus' });
    expect(
      editSections(sections, {
        type: 'rename',
        index: 1,
        replacement: createSection('chorus', 'Chorus'),
      }),
    ).toStrictEqual({ blocked: 'Chorus' });
  });

  it('keeps labeled and unlabeled recalls when renaming a chorus', () => {
    const source = '{soc: A}\nOne\n{eoc}\n{chorus}\n{chorus: Final A}';
    const renamed = apply(source, {
      type: 'rename',
      index: 0,
      replacement: createSection('chorus', 'New name'),
    });

    expect(chartSections(renamed).map(({ title, lines }) => [title, ...lines])).toStrictEqual([
      ['New name', 'One'],
      ['New name', 'One'],
      ['Final A', 'One'],
    ]);
  });

  it('preserves directives and links when moving a verse and copying or removing a repeat', () => {
    const verse = '{sov}\r\nTwo\r\n{eov}';
    const chorus = '{soc: A}\r\n{ci: Softly}\r\n[D]One\r\n{eoc}';
    const repeat = '{chorus: label="Final A"}';
    const source = [verse, chorus, repeat].join('\r\n');
    const moved = apply(source, { type: 'move', index: 0, to: 1 });

    expect(moved).toBe([chorus, verse, repeat].join('\r\n'));

    const doubled = apply(moved, { type: 'duplicate', index: 2 });

    expect(doubled).toBe([chorus, verse, repeat, repeat].join('\r\n'));
    expect(apply(doubled, { type: 'delete', index: 2 })).toBe(moved);
  });

  it('links an imported orphan only when the repeat itself moves after a chorus', () => {
    const source = '{chorus: Final A}\n{soc: A}\nOne\n{eoc}';

    expect(editSections(score(source).sections, { type: 'move', index: 1, to: 0 })).toStrictEqual({
      blocked: 'Final A',
    });

    const moved = apply(source, { type: 'move', index: 0, to: 1 });

    expect(chartSections(moved).at(-1)?.lines).toStrictEqual(['One']);
  });
});

import { describe, expect, it } from 'vitest';
import { chartSections } from './ChordPro';
import { maxChartLength, maxSequenceLength } from './Limits';
import { orderedSections, validSequence } from './Sequence';

const sections = chartSections(
  '# Verse\n[G]Light\n{soc: Refrain}\n[C]Rise\n{eoc}\n#sundae-color: #227799\n{chorus: Ending}',
);

describe(orderedSections, () => {
  it('resolves linked choruses before omitting their source and repeating an ending', () => {
    const ordered = orderedSections(sections, [2, 0, 2]);

    expect(ordered.map((item) => item.position)).toStrictEqual([2, 0, 2]);
    expect(ordered[0]).toMatchObject({ title: 'Ending', color: '#227799', lines: ['[C]Rise'] });
    expect(ordered[0]).toBe(ordered[2]);
    expect(ordered[0]?.lines).toBe(sections[1]?.lines);
    expect(sections.map((item) => item.position)).toStrictEqual([0, 1, 2]);
  });

  it('uses the full chart for an absent or incompatible saved order', () => {
    expect(orderedSections(sections)).toBe(sections);
    expect(orderedSections(sections, [1, 3])).toBe(sections);
  });
});

describe(validSequence, () => {
  it('requires valid source positions and at least one playable section', () => {
    expect(validSequence(sections, [2, 2])).toBeTruthy();
    expect(validSequence(sections, [1, 3])).toBeFalsy();
    expect(validSequence(sections, [])).toBeFalsy();
    expect(validSequence(chartSections('# Intro\n# Verse\nMorning'), [0])).toBeFalsy();
  });

  it('limits the number and expanded size of repeats', () => {
    expect(
      validSequence(
        sections,
        Array.from({ length: maxSequenceLength + 1 }, () => 1),
      ),
    ).toBeFalsy();

    const long = chartSections('x'.repeat(maxChartLength));

    expect(validSequence(long, [0, 0])).toBeTruthy();
    expect(validSequence(long, [0, 0, 0])).toBeFalsy();
  });
});

import type { chartSections } from './ChordPro';
import { maxChartLength, maxSequenceLength } from './Limits';

type Sections = ReturnType<typeof chartSections>;

/**
 * Resolves the order after parsing linked choruses.
 * @param sections - Published sections in source order.
 * @param sequence - Source indexes for this entry.
 * @returns Occurrences in performance order, each retaining its source position.
 */
export function orderedSections(sections: Sections, sequence?: readonly number[]) {
  if (!sequence?.length) {
    return sections;
  }
  const ordered: Sections = [];
  for (const index of sequence) {
    const section = sections[index];
    if (!section) {
      return sections;
    }
    ordered.push(section);
  }
  return ordered;
}

/**
 * Limits extra text from repeats and requires a playable part of the pinned chart.
 * @param sections - Published sections in source order.
 * @param sequence - Proposed source indexes.
 * @returns Whether this order can be saved for this chart.
 */
export function validSequence(sections: Sections, sequence: readonly number[]) {
  if (sequence.length > maxSequenceLength) {
    return false;
  }
  let remaining = maxChartLength;
  const seen = new Set<number>();
  let playable = false;
  for (const position of sequence) {
    const section = sections[position];
    if (!section) {
      return false;
    }
    playable ||= section.lines.length > 0;
    if (seen.has(position)) {
      remaining -= section.title.length;
      for (const line of section.lines) {
        remaining -= line.length;
      }
      if (remaining < 0) {
        return false;
      }
    }
    seen.add(position);
  }
  return playable;
}

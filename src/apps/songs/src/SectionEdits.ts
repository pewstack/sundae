import type { SongSection } from './ChartStructure';
import { directive, renameHeading } from './ChordPro';

export type SectionEdit =
  | { type: 'move'; index: number; to: number }
  | { type: 'delete' | 'duplicate'; index: number }
  | { type: 'rename'; index: number; replacement: SongSection };

export function isChorus(section: SongSection) {
  return directive(section.start ?? '')?.name === 'start_of_chorus';
}

export function customizeSection(
  section: SongSection,
  change: { title: string; color?: string },
): SongSection | undefined {
  const title = change.title.trim();
  if (
    !title ||
    /[{}\r\n]/u.test(title) ||
    (change.color && !/^#[\da-f]{6}$/iu.test(change.color))
  ) {
    return undefined;
  }
  const start =
    section.start && title === section.title ? section.start : renameHeading(section.start, title);
  return { ...section, title, start, color: change.color };
}

function proposeEdit(sections: SongSection[], edit: SectionEdit) {
  const { index } = edit;
  const current = sections[index];
  if (!current) {
    return null;
  }
  switch (edit.type) {
    case 'move': {
      if (edit.to === index || !sections[edit.to]) {
        return null;
      }
      return {
        sections: sections.toSpliced(index, 1).toSpliced(edit.to, 0, current),
        active: edit.to,
      };
    }
    case 'delete': {
      if (sections.length === 1) {
        return null;
      }
      return { sections: sections.toSpliced(index, 1), active: Math.max(0, index - 1) };
    }
    case 'duplicate': {
      if (current.repeatOf === -1) {
        return null;
      }
      // A copy is a distinct chorus even when its label and lyrics are identical.
      return { sections: sections.toSpliced(index + 1, 0, { ...current }), active: index + 1 };
    }
    case 'rename': {
      if (current.repeatOf !== undefined) {
        return null;
      }
      const renamed = {
        ...edit.replacement,
        color: current.color,
        lines: current.lines,
        sourceIndex: current.sourceIndex,
      };
      return { sections: sections.with(index, renamed), active: index };
    }
    default: {
      return null;
    }
  }
}

/**
 * Keeps each repeat bound to the same chorus when ChordPro resolves the new order.
 * @param sections - Parsed sections before the edit.
 * @param edit - A visual change to the arrangement.
 * @returns The updated selection and sections, the first affected repeat, or nothing for a no-op.
 */
export function editSections(sections: SongSection[], edit: SectionEdit) {
  const next = proposeEdit(sections, edit);
  if (!next) {
    return null;
  }
  let chorus = -1;
  for (const [index, section] of next.sections.entries()) {
    if (isChorus(section)) {
      chorus = index;
    }
    const original = section.repeatOf;
    if (original === undefined) {
      continue;
    }
    // Renaming replaces an object in place. All other edits retain the original objects.
    const same =
      edit.type === 'rename' ? chorus === original : next.sections[chorus] === sections[original];
    const repair = original === -1 && edit.type === 'move' && index === edit.to;
    if (!same && !repair) {
      return { blocked: section.title };
    }
    if (chorus !== original) {
      next.sections[index] = { ...section, repeatOf: chorus };
    }
  }
  return next;
}

import { chorusHeading, comment, directive, sectionHeading } from './ChordPro';
import type { SectionLabels } from './ChordPro';

export type SongSection = {
  title: string;
  lines: string[];
  start?: string;
  end?: string;
  after?: string[];
  repeatOf?: number;
};

type Structure = { headers: string[]; sections: SongSection[]; newline: string };
type Labels = SectionLabels & { first: string };
type Directive = NonNullable<ReturnType<typeof directive>>;

export function createSection(kind: string, title: string): SongSection {
  return {
    title,
    lines: [''],
    start: `{start_of_${kind}: ${title}}`,
    end: `{end_of_${kind}}`,
  };
}

// These environments contain notation or code rather than editable lyrics.
const sourceOnly = new Set(['tab', 'grid', 'abc', 'ly', 'lilypond', 'svg', 'textblock']);

function readBlock(options: {
  lines: string[];
  index: number;
  item: Directive;
  labels: Labels;
}): SongSection | undefined {
  const { lines, index, item, labels } = options;
  const kind = item.name.slice('start_of_'.length);
  if (!/^\w+$/u.test(kind) || sourceOnly.has(kind)) {
    return undefined;
  }
  for (let cursor = index + 1; cursor < lines.length; cursor += 1) {
    const line = lines[cursor] ?? '';
    const name = directive(line)?.name;
    if (name === `end_of_${kind}`) {
      return {
        title: sectionHeading(item, labels),
        start: lines[index],
        lines: lines.slice(index + 1, cursor),
        end: line,
      };
    }
    if (name === 'chorus' || name?.startsWith('start_of_') || name?.startsWith('end_of_')) {
      return undefined;
    }
  }
  return undefined;
}

function appendLine(structure: Structure, line: string, first: string) {
  const { sections, headers } = structure;
  const previous = sections.at(-1);
  if (previous && !previous.end && previous.repeatOf === undefined) {
    previous.lines.push(line);
  } else if (
    line.trim() &&
    (comment(line) !== undefined || (!directive(line) && !line.startsWith('#')))
  ) {
    sections.push({ title: first, lines: [line] });
  } else if (previous) {
    previous.after ??= [];
    previous.after.push(line);
  } else {
    headers.push(line);
  }
}

/**
 * Keeps original section delimiters and incidental lines intact across visual edits.
 * @param chart ChordPro source or a chart with legacy hash headings.
 * @param labels Localized defaults for sections without labels.
 * @returns The editable chart, or undefined if a block requires the source editor.
 */
export function readStructure(chart: string, labels: Labels): Structure | undefined {
  const lines = chart ? chart.split(/\r\n?|\n/u) : [];
  const newline = chart.match(/\r\n?|\n/u)?.[0] ?? '\n';
  const structure: Structure = { headers: [], sections: [], newline };
  const { sections } = structure;
  let chorus = -1;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? '';
    const item = directive(line);
    if (item?.name.startsWith('start_of_')) {
      const section = readBlock({ lines, index, item, labels });
      if (!section) {
        return undefined;
      }
      if (item.name === 'start_of_chorus') {
        chorus = sections.length;
      }
      sections.push(section);
      index += section.lines.length + 1;
    } else if (item?.name.startsWith('end_of_')) {
      return undefined;
    } else if (item?.name === 'chorus') {
      const title = chorusHeading(item, sections[chorus]?.title ?? labels.chorus);
      sections.push({ title, start: line, repeatOf: chorus, lines: [] });
    } else if (line.startsWith('# ') && line.slice(2).trim()) {
      sections.push({ title: line.slice(2), start: line, lines: [] });
    } else {
      appendLine(structure, line, labels.first);
    }
  }
  if (!sections.length) {
    sections.push(createSection('verse', labels.first));
  }
  return structure;
}

export function writeStructure(structure: Structure) {
  const source = [...structure.headers];
  for (const [index, section] of structure.sections.entries()) {
    const previous = structure.sections[index - 1];
    // Two unmarked sections would otherwise merge when duplicating or moving a verse.
    if (!section.start && previous && !previous.end && previous.repeatOf === undefined) {
      source.push(`{start_of_verse: ${section.title}}`, ...section.lines, '{end_of_verse}');
      continue;
    }
    if (section.start) {
      source.push(section.start);
    }
    source.push(...section.lines);
    if (section.end) {
      source.push(section.end);
    }
    if (section.after) {
      source.push(...section.after);
    }
  }
  return source.join(structure.newline);
}

/**
 * Maps editable lyrics to source lines without exposing directives as editable text.
 * @param lines Raw body of a single ChordPro section.
 * @returns Editable rows and any performance cues after the final lyric.
 */
export function lyricRows(lines: string[]) {
  const rows: { index: number; line: string; cues: string[] }[] = [];
  let cues: string[] = [];
  for (const [index, line] of lines.entries()) {
    const cue = comment(line);
    if (cue !== undefined) {
      cues.push(cue);
    } else if (!line.startsWith('#') && !directive(line)) {
      rows.push({ index, line, cues });
      cues = [];
    }
  }
  if (!rows.length) {
    rows.push({ index: lines.length, line: '', cues });
    cues = [];
  }
  return { rows, cues };
}

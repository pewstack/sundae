const aliases = new Map([
  ['t', 'title'],
  ['st', 'subtitle'],
  ['c', 'comment'],
  ['ci', 'comment_italic'],
  ['cb', 'comment_box'],
  ['sov', 'start_of_verse'],
  ['eov', 'end_of_verse'],
  ['soc', 'start_of_chorus'],
  ['eoc', 'end_of_chorus'],
  ['sob', 'start_of_bridge'],
  ['eob', 'end_of_bridge'],
  ['sot', 'start_of_tab'],
  ['eot', 'end_of_tab'],
  ['sog', 'start_of_grid'],
  ['eog', 'end_of_grid'],
]);

// These environments contain notation or code rather than editable lyrics.
export const sourceBlockEnds: ReadonlyMap<string, string> = new Map(
  ['tab', 'grid', 'abc', 'ly', 'lilypond', 'svg', 'textblock'].map((kind) => [
    `start_of_${kind}`,
    `end_of_${kind}`,
  ]),
);

// Retain the source verbatim, including unknown directives.
export function directive(line: string): { name: string; value: string } | undefined {
  const text = line.trim();
  if (!text.startsWith('{') || !text.endsWith('}')) {
    return undefined;
  }
  const body = text
    .slice(1, -1)
    .trim()
    .replace(/^meta[:\s]+/iu, '');
  const name = body.split(/[:\s]/u, 1)[0]?.toLowerCase();
  if (!name) {
    return undefined;
  }
  return {
    name: aliases.get(name) ?? name,
    value: body.slice(name.length).replace(/^[:\s]+/u, ''),
  };
}

export function comment(line: string) {
  const item = directive(line);
  return item && ['comment', 'comment_italic', 'comment_box', 'highlight'].includes(item.name)
    ? item.value
    : undefined;
}

export type SectionLabels = { verse: string; chorus: string; bridge: string };

export function sectionHeading(item: { name: string; value: string }, labels?: SectionLabels) {
  const kind = item.name.slice('start_of_'.length);
  if (item.value) {
    return item.value.match(/\blabel=["']([^"']+)["']/u)?.[1] ?? item.value;
  }
  if (labels && (kind === 'verse' || kind === 'chorus' || kind === 'bridge')) {
    return labels[kind];
  }
  return kind.replaceAll('_', ' ');
}

export function chorusHeading(item: { name: string; value: string }, fallback?: string) {
  return item.value ? sectionHeading(item) : (fallback ?? item.name);
}

function displayLine(line: string) {
  return line.trim() && !line.startsWith('#') && (!directive(line) || comment(line) !== undefined);
}

export function chartSections(chart: string, headings?: SectionLabels) {
  type Section = { title: string; lines: string[]; position: number };
  const sections: Section[] = [];
  let active: Section | undefined;
  let chorus: Section | undefined;
  let inBlock = false;
  // Bound rendered repeats even for unusually large or recursive input.
  let repeatBudget = 100_000;
  let chorusLength = 0;
  function start(title: string, lines: string[] = []) {
    const section = { title, lines, position: sections.length };
    sections.push(section);
    return section;
  }

  for (const line of chart.split(/\r\n?|\n/u)) {
    const item = directive(line);
    if (item?.name.startsWith('start_of_')) {
      active = start(sectionHeading(item, headings));
      inBlock = true;
      if (item.name === 'start_of_chorus') {
        chorus = active;
        chorusLength = 0;
      }
    } else if (item?.name.startsWith('end_of_')) {
      inBlock = false;
      active = undefined;
    } else if (item?.name === 'chorus') {
      repeatBudget -= chorusLength;
      start(
        chorusHeading(item, chorus?.title ?? headings?.chorus),
        repeatBudget >= 0 ? chorus?.lines : [],
      );
      active = undefined;
    } else if (!inBlock && line.startsWith('# ')) {
      // Retain the short heading notation used by the original text editor.
      active = start(line.slice(2).trim());
    } else if (displayLine(line)) {
      active ??= start('');
      active.lines.push(line);
      if (active === chorus) {
        chorusLength += line.length;
      }
    }
  }
  return sections;
}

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

const label = /(?<!\S)label=(?:"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'|([^\s"']+))/u;
const attributes = /^[\w-]+=/u;

function explicitHeading(value: string) {
  const match = label.exec(value);
  const text = match?.[1] ?? match?.[2] ?? match?.[3];
  if (text) {
    return text.replaceAll(/\\(["'\\])/gu, '$1');
  }
  return value && !attributes.test(value) ? value : undefined;
}

export function sectionHeading(item: { name: string; value: string }, labels?: SectionLabels) {
  const title = explicitHeading(item.value);
  if (title) {
    return title;
  }
  const kind = item.name.slice('start_of_'.length);
  if (labels && (kind === 'verse' || kind === 'chorus' || kind === 'bridge')) {
    return labels[kind];
  }
  return kind.replaceAll('_', ' ');
}

// Change only the heading, retaining the original directive, alias and any other attributes.
export function renameHeading(start: string | undefined, title: string) {
  const item = start && directive(start);
  if (!start || !item) {
    return `# ${title}`;
  }
  const quoted = `label="${title.replaceAll(/["\\]/gu, '\\$&')}"`;
  let replacement = title;
  if (label.test(item.value)) {
    replacement = item.value.replace(label, () => quoted);
  } else if (attributes.test(item.value)) {
    replacement = `${item.value} ${quoted}`;
  } else if (title.startsWith(':') || attributes.test(title) || label.test(title)) {
    replacement = quoted;
  }
  if (!item.value) {
    return start.replace(/[:\s]*\}(\s*)$/u, (_, space: string) => `: ${replacement}}${space}`);
  }
  const index = start.lastIndexOf(item.value);
  return start.slice(0, index) + replacement + start.slice(index + item.value.length);
}

// Only a color comment immediately before a heading belongs to that section.
export function sectionColor(lines: string[], index: number): string | undefined {
  const color = lines[index]?.match(/^#sundae-color: (#[\da-fA-F]{6})$/u)?.[1];
  if (color) {
    const next = lines[index + 1] ?? '';
    const name = directive(next)?.name;
    if (name?.startsWith('start_of_') || name === 'chorus' || /^# \s*\S/u.test(next)) {
      return color;
    }
  }
  return undefined;
}

export function chorusHeading(item: { name: string; value: string }, fallback?: string) {
  return explicitHeading(item.value) ?? fallback ?? item.name;
}

function displayLine(line: string) {
  return line.trim() && !line.startsWith('#') && (!directive(line) || comment(line) !== undefined);
}

export function chartSections(chart: string, headings?: SectionLabels) {
  type Section = { title: string; color?: string; lines: string[]; position: number };
  const sections: Section[] = [];
  let active: Section | undefined;
  let chorus: Section | undefined;
  let inBlock = false;
  // Bound rendered repeats even for unusually large or recursive input.
  let repeatBudget = 100_000;
  let chorusLength = 0;
  function start(title: string, options?: { lines?: string[]; color?: string }) {
    const section: Section = { title, lines: options?.lines ?? [], position: sections.length };
    if (options?.color) {
      section.color = options.color;
    }
    sections.push(section);
    return section;
  }

  function repeat(item: { name: string; value: string }, color?: string) {
    repeatBudget -= chorusLength;
    start(chorusHeading(item, chorus?.title ?? headings?.chorus), {
      lines: repeatBudget >= 0 ? chorus?.lines : [],
      color: color ?? chorus?.color,
    });
  }

  const lines = chart.split(/\r\n?|\n/u);
  for (const [index, line] of lines.entries()) {
    const item = directive(line);
    const color = sectionColor(lines, index - 1);
    if (item?.name.startsWith('start_of_')) {
      active = start(sectionHeading(item, headings), { color });
      inBlock = true;
      if (item.name === 'start_of_chorus') {
        chorus = active;
        chorusLength = 0;
      }
    } else if (item?.name.startsWith('end_of_')) {
      inBlock = false;
      active = undefined;
    } else if (item?.name === 'chorus') {
      repeat(item, color);
      active = undefined;
    } else if (!inBlock && line.startsWith('# ')) {
      // Retain the short heading notation used by the original text editor.
      active = start(line.slice(2).trim(), { color });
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

import { lyrics, syllables, transposeChart } from './Chart';
import type { Key } from './Chart';
import { lyricRows } from './ChartStructure';
import { directive } from './ChordPro';

export type Note = { at: number; symbol: string };

export function palette(key: Key) {
  const minor = key.endsWith('m');
  const template = minor
    ? '[Am] [Bdim] [C] [Dm] [Em] [F] [G]'
    : '[C] [Dm] [Em] [F] [G] [Am] [Bdim]';
  return transposeChart(template, { from: minor ? 'Am' : 'C', to: key })
    .split(' ')
    .map((item) => item.slice(1, -1));
}

export function setTags(chart: string, tags: string[]) {
  const newline = chart.match(/\r\n?|\n/u)?.[0] ?? '\n';
  const lines = chart.split(/\r\n?|\n/u).filter((line) => {
    const item = directive(line);
    return item?.name !== 'tags' && item?.name !== 'keywords';
  });
  if (tags.length) {
    lines.unshift(`{tags: ${tags.join(', ')}}`);
  }
  return lines.join(newline);
}

export function readLine(line: string) {
  const notes: Note[] = [];
  let text = '';
  for (const part of syllables(line)) {
    if (part.symbol) {
      notes.push({ at: text.length, symbol: part.symbol });
    }
    text += part.text;
  }
  return { text, notes };
}

export function writeLine(text: string, notes: Note[]) {
  let result = '';
  let start = 0;
  for (const note of notes) {
    result += `${text.slice(start, note.at)}[${note.symbol}]`;
    start = note.at;
  }
  return result + text.slice(start);
}

export function placeChord(options: { line: string; at: number; symbol: string; index?: number }) {
  const { text, notes } = readLine(options.line);
  const at = Math.min(options.at, text.length);
  const index = options.index ?? notes.findIndex((note) => note.at === at);
  const note = { at, symbol: options.symbol };
  if (index >= 0) {
    return writeLine(text, options.symbol ? notes.with(index, note) : notes.toSpliced(index, 1));
  }
  if (!options.symbol) {
    return options.line;
  }
  return writeLine(
    text,
    [...notes, note].toSorted((a, b) => a.at - b.at),
  );
}

/**
 * Preserves chord anchors on the unchanged parts of a lyric.
 * @param options - Original line, new text and caret after the change.
 * @returns The updated line with its inline chords.
 */
export function changeLyric(options: { line: string; value: string; caret: number }) {
  const { text, notes } = readLine(options.line);
  const { value, caret } = options;
  const delta = value.length - text.length;
  const end = caret - delta;
  let start = 0;
  while (start < Math.min(caret, end) && text[start] === value[start]) {
    start += 1;
  }
  return writeLine(
    value,
    notes.map(({ at, symbol }) => {
      if (at < start || (at === start && start === text.length)) {
        return { at, symbol };
      }
      return { at: at >= end ? at + delta : start, symbol };
    }),
  );
}

/**
 * Keeps a chord over the word that follows the cursor.
 * @param line - The chart line including chords.
 * @param at - The cursor offset in the lyrics.
 * @returns The two chart lines on either side of the cursor.
 */
export function splitLine(line: string, at: number) {
  const { text, notes } = readLine(line);
  return [
    writeLine(
      text.slice(0, at),
      notes.filter((note) => note.at < at),
    ),
    writeLine(
      text.slice(at),
      notes.filter((note) => note.at >= at).map((note) => ({ ...note, at: note.at - at })),
    ),
  ] as const;
}

export function pasteLines(options: { line: string; start: number; end: number; paste: string }) {
  const append = options.start === lyrics(options.line).length;
  const before = append ? options.line : splitLine(options.line, options.start)[0];
  const after = append ? '' : splitLine(options.line, options.end)[1];
  const inserted = (before + options.paste).split(/\r\n?|\n/u);
  const last = inserted.length - 1;
  const caret = lyrics(inserted[last] ?? '').length;
  inserted[last] += after;
  return { inserted, caret };
}

/**
 * Replaces the editable rows while retaining cues, directives and chord-only lines.
 * @param lines - Original section body.
 * @param inserted - Pasted or typed rows, including any new chord positions.
 * @returns The updated section body.
 */
export function replaceLyrics(lines: string[], inserted: string[]) {
  const { rows } = lyricRows(lines);
  const replacements = lyricRows(inserted).rows;
  const next: string[] = [];
  let start = 0;
  let pasteStart = 0;
  for (const [index, row] of rows.entries()) {
    next.push(...lines.slice(start, row.index));
    start = row.index + 1;
    const replacement = replacements[index];
    if (replacement) {
      next.push(...inserted.slice(pasteStart, replacement.index));
      pasteStart = replacement.index + 1;
    }
    const value = replacement?.line ?? '';
    // Explicit pasted chords take precedence over the existing anchors on that row.
    const line =
      lyrics(value) === value ? changeLyric({ line: row.line, value, caret: value.length }) : value;
    if (line || replacement) {
      next.push(line);
    }
  }
  return [...next, ...inserted.slice(pasteStart), ...lines.slice(start)];
}

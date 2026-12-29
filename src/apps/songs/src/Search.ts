import { lyrics, plainText } from './Chart';
import { directive } from './ChordPro';

/**
 * Normalizes text so a search ignores case, accents, ligatures and punctuation.
 * @param value - Lyrics, credits or a query as the musician typed it.
 * @returns The folded form used for every comparison and for stored search text.
 */
function fold(value: string) {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replaceAll(/\p{M}/gu, '')
    .replaceAll('œ', 'oe')
    .replaceAll('æ', 'ae')
    .replaceAll(/['’ʼ]/gu, '')
    .replaceAll(/[^\p{L}\p{N}]+/gu, ' ');
}

// Lyric lines of a chart without chords, directives, comments or formatting.
function lyricLines(chart: string) {
  const lines: string[] = [];
  for (const source of chart.split(/\r\n?|\n/u)) {
    if (source.startsWith('#') || directive(source)) {
      continue;
    }
    const line = plainText(lyrics(source)).trim();
    if (line) {
      lines.push(line);
    }
  }
  return lines;
}

export function highlightRange(text: string, query: string): [number, number] | undefined {
  const needle = fold(query).trim();
  if (!needle) {
    return undefined;
  }
  // Map folded offsets back to the original string, including decomposed accents and ligatures.
  let normalized = '';
  const offsets: number[] = [];
  for (const match of text.matchAll(/\P{M}\p{M}*|\p{M}+/gu)) {
    const part = fold(match[0]);
    if (part === ' ' && normalized.endsWith(' ')) {
      continue;
    }
    const previous = normalized.length;
    normalized += part;
    for (let offset = previous; offset < normalized.length; offset += 1) {
      offsets.push(match.index);
    }
  }
  const start = normalized.indexOf(needle);
  const first = offsets[start];
  if (first === undefined) {
    return undefined;
  }
  const last = start + needle.length - 1;
  let end = last + 1;
  while (offsets[end] === offsets[last]) {
    end += 1;
  }
  return [first, offsets[end] ?? text.length];
}

function excerpt(text: string, needle: string) {
  const match = highlightRange(text, needle);
  if (!match) {
    return text;
  }
  const start = Math.max(match[0] - 25, 0);
  const end = match[1] + 35;
  return `${start ? '…' : ''}${text.slice(start, end)}${end < text.length ? '…' : ''}`;
}

function lyricExcerpt(chart: string, needle: string): string | undefined {
  const lines: string[] = [];
  for (const line of lyricLines(chart)) {
    if (fold(line).includes(needle)) {
      return line.length > 100 ? excerpt(line, needle) : line;
    }
    lines.push(line);
  }
  // The words a musician remembers can straddle two or more lines.
  if (!needle.includes(' ')) {
    return undefined;
  }
  const combined = lines.join(' ');
  if (!fold(combined).includes(needle)) {
    return undefined;
  }
  return excerpt(combined, needle);
}

type Searchable = { title: string; writer: string; chart: string; artist?: string };

/**
 * Describes one revision the way Postgres stores it for searching. Holds exactly the
 * fields `findSongs` matches, one per line, so neither finds what the other misses.
 * @param song - Credits and chart of the published revision.
 * @returns Folded credits and lyrics, one field per line.
 */
export function searchText(song: Searchable) {
  const credits = [song.title, song.writer, song.artist ?? ''];
  return [...credits, lyricLines(song.chart).join(' ')]
    .map((field) => fold(field).trim())
    .join('\n');
}

// The folded phrase Postgres matches against stored search text.
export function searchNeedle(query: string) {
  return fold(query).trim();
}

/**
 * Describes why each arrangement matched the query.
 * @param songs - Credits and charts of the arrangements to describe.
 * @param query - The search text as the musician typed it.
 * @returns Each matching arrangement with the lyric, artist or writer to show.
 */
export function findSongs<T extends Searchable>(songs: T[], query: string) {
  const needle = searchNeedle(query);
  return songs.flatMap((song) => {
    const snippet = needle ? lyricExcerpt(song.chart, needle) : undefined;
    const artist =
      needle && song.artist && fold(song.artist).includes(needle) ? song.artist : undefined;
    return snippet ||
      artist ||
      fold(song.title).includes(needle) ||
      fold(song.writer).includes(needle)
      ? [{ song, snippet: snippet ?? artist ?? song.writer }]
      : [];
  });
}

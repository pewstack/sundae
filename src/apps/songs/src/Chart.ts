import { directive, sourceBlockEnds } from './ChordPro';

export { chartSections } from './ChordPro';

const major = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'] as const;
const minor = [
  'Cm',
  'C♯m',
  'Dm',
  'E♭m',
  'Em',
  'Fm',
  'F♯m',
  'Gm',
  'G♯m',
  'Am',
  'B♭m',
  'Bm',
] as const;
export const keys = [...major, 'C♯', 'G♭', 'C♭', ...minor, 'A♯m', 'D♯m', 'A♭m'] as const;
export type Key = (typeof keys)[number];

const sharps = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const flats = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
const letters = 'CDEFGAB';
// Match actual chord symbols without swallowing literal text like [Bridge] or [Again].
const chord =
  /\[([A-G](?:maj|min|dim|aug|add|sus|omit|alt|no|Maj|Min|M|m|Δ|ø|°|[\d+#♯b♭(),.-]|\/[A-G\d])*)\]/gu;

export function isChord(symbol: string) {
  return (
    symbol.length > 0 && symbol.length <= 48 && `[${symbol}]`.match(chord)?.[0] === `[${symbol}]`
  );
}

function pitch(note: string) {
  const offset =
    Number(note.includes('♯') || note.includes('#')) -
    Number(note.includes('♭') || note.includes('b'));
  return (sharps.indexOf(note.charAt(0)) + offset + 12) % 12;
}

export function parseKey(value: string) {
  const normalized = value
    .replace('#', '♯')
    .replace('b', '♭')
    .replace(/min$/u, 'm')
    .replace(/maj$/u, '');
  return keys.find((key) => key === normalized);
}

export function shapesFor(key: Key, capo: number): Key {
  const names = key.endsWith('m') ? minor : major;
  return capo % 12 ? (names[(pitch(key) - capo + 12) % 12] ?? key) : key;
}

export function transposeChart(chart: string, change: { from: Key; to: Key }) {
  const { from, to } = change;
  if (from === to) {
    return chart;
  }
  const shift = pitch(to) - pitch(from);
  const steps = letters.indexOf(to.charAt(0)) - letters.indexOf(from.charAt(0));
  const names = to.includes('♭') || ['F', 'Dm', 'Gm', 'Cm', 'Fm'].includes(to) ? flats : sharps;
  function transposeNote(match: string, prefix: string, note: string) {
    const index = (pitch(note) + shift + 12) % 12;
    // Keep scale degrees correctly spelled, e.g. E♯ in F♯ rather than F.
    const letter = letters.charAt((letters.indexOf(note.charAt(0)) + steps + 7) % 7);
    const accidental = (index - pitch(letter) + 12) % 12;
    const spelling = accidental === 11 ? '♭' : ['', '♯'][accidental];
    const name = spelling === undefined ? names[index] : letter + spelling;
    return name ? prefix + name : match;
  }
  let sourceEnd: string | undefined;
  return chart.replaceAll(/[^\r\n]+/gu, (line) => {
    const item = directive(line);
    if (sourceEnd) {
      if (item?.name === sourceEnd) {
        sourceEnd = undefined;
      }
      return line;
    }
    if (item?.name === 'key' && parseKey(item.value)) {
      const index = line.lastIndexOf(item.value);
      const key = item.value.replace(/^[A-G][#♯b♭]?/u, (note) => transposeNote(note, '', note));
      return `${line.slice(0, index)}${key}${line.slice(index + item.value.length)}`;
    }
    if (item) {
      sourceEnd = sourceBlockEnds.get(item.name);
      return line;
    }
    if (line.startsWith('#')) {
      return line;
    }
    return line.replaceAll(
      chord,
      (_, symbol: string) => `[${symbol.replaceAll(/(^|\/)([A-G][#♯b♭]?)/gu, transposeNote)}]`,
    );
  });
}

export function lyrics(line: string) {
  return line.replaceAll(chord, '');
}

export function syllables(word: string) {
  const parts = word.split(chord);
  const fragments = [{ symbol: '', text: parts[0] ?? '', offset: 0 }];
  for (let index = 1; index < parts.length; index += 2) {
    fragments.push({ symbol: parts[index] ?? '', text: parts[index + 1] ?? '', offset: index });
  }
  return fragments.filter((part) => part.symbol || part.text);
}

const formattingTag = /^<\/?(?:b|i|u|s|small|big|sup|sub|span|tt)(?:\s[^<>]*)?\/?>$/iu;

export function plainText(line: string) {
  if (!line.includes('<')) {
    return line;
  }
  // Keep each tag intact, including malformed ones. Only ChordPro formatting
  // is omitted. The remaining tokens are literal text for search and rendering.
  return line
    .split(/(<[a-z/<][^>]*>?)/iu)
    .filter((token) => !formattingTag.test(token))
    .join('');
}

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
  for (const source of chart.split(/\r\n?|\n/u)) {
    if (source.startsWith('#') || directive(source)) {
      continue;
    }
    const line = plainText(lyrics(source)).trim();
    if (fold(line).includes(needle)) {
      return line.length > 100 ? excerpt(line, needle) : line;
    }
    if (line) {
      lines.push(line);
    }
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

export function findSongs<
  T extends { title: string; writer: string; chart: string; artist?: string },
>(songs: T[], query: string) {
  const needle = fold(query).trim();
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

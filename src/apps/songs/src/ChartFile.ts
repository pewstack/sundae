import { isChord, parseKey } from './Chart';
import { directive } from './ChordPro';
import type { SongFields } from './contracts';
import {
  maxCcliLength,
  maxCreditsLength,
  maxDetailLength,
  maxMeterLength,
  maxTempo,
  minTempo,
} from './Limits';

const writers = new Set(['writer', 'author', 'composer', 'lyricist']);
export const textDirectives = [
  ['title', 'title'],
  ['subtitle', 'arrangement'],
  ['artist', 'artist'],
  ['composer', 'writer'],
  ['copyright', 'credits'],
  ['language', 'language'],
  ['source', 'source'],
  ['ccli', 'ccli'],
  ['time', 'meter'],
] as const;

function readDirectives(chart: string) {
  const values = new Map<string, string>();
  const authors = new Set<string>();
  const tags = new Set<string>();
  for (const line of chart.split(/\r\n?|\n/u)) {
    const item = directive(line);
    if (!item?.value) {
      continue;
    }
    if (writers.has(item.name)) {
      authors.add(item.value);
    }
    if (item.name === 'tags' || item.name === 'keywords') {
      for (const tag of item.value.split(',')) {
        const label = tag.trim();
        if (label) {
          tags.add(label);
        }
      }
    }
    if (!values.has(item.name)) {
      values.set(item.name, item.value);
    }
  }
  return { values, authors, tags };
}

export function chartMetadata(chart: string) {
  const { values, authors, tags } = readDirectives(chart);
  const fields: Partial<SongFields> = {};
  const tempo = Number(values.get('tempo'));
  const key = parseKey(values.get('key') ?? '');
  if (Number.isInteger(tempo) && tempo >= minTempo && tempo <= maxTempo) {
    fields.tempo = tempo;
  }
  if (key) {
    fields.key = key;
  }
  const oversized = new Set<string>();
  const limits = new Map([
    ['meter', maxMeterLength],
    ['ccli', maxCcliLength],
    ['credits', maxCreditsLength],
  ]);
  for (const [name, field] of textDirectives) {
    const value = field === 'writer' ? [...authors].join(', ') : values.get(name);
    const maxLength = limits.get(field) ?? maxDetailLength;
    if (value && (value.length > maxLength || (name === 'ccli' && !/^\d+$/u.test(value)))) {
      oversized.add(name);
    } else if (value) {
      fields[field] = value;
    }
  }
  return {
    fields,
    oversized,
    capo: values.get('capo'),
    duration: values.get('duration'),
    tags: [...tags],
    unsupportedKey: key ? undefined : values.get('key'),
  };
}

// Older revisions kept CCLI only in the source. An explicit empty field clears that number.
export function revisionCcli(fields: SongFields) {
  if (fields.ccli !== undefined || !/\bccli\b/iu.test(fields.chart)) {
    return fields.ccli;
  }
  return chartMetadata(fields.chart).fields.ccli;
}

export function unknownChords(chart: string) {
  const unknown = new Set<string>();
  for (const line of chart.split(/\r\n?|\n/u)) {
    if (directive(line) || line.startsWith('#')) {
      continue;
    }
    for (const match of line.matchAll(/\[([^\s[\]]+)\]/gu)) {
      if (match[1] && !isChord(match[1])) {
        unknown.add(match[0]);
      }
    }
  }
  return [...unknown].slice(0, 5);
}

const cleanValue = (value: string) => value.replaceAll(/[\r\n]+/gu, ' ').replaceAll(/[{}]/gu, '');
const format = (name: string, value: string) => `{${name}: ${cleanValue(value)}}`;

type ChartFields = Partial<Omit<SongFields, 'tempo'>> & { tempo?: string | number };

// An explicit edit may replace source values that were too long to prefill the form.
export function writeMetadata(options: { chart: string; song: ChartFields; edited?: boolean }) {
  const { chart, song } = options;
  const { fields: original, oversized } = chartMetadata(chart);
  const metadata = new Map<string, string | undefined>();
  for (const [name, field] of textDirectives) {
    if (options.edited || !oversized.has(name)) {
      metadata.set(name, song[field]);
    }
  }
  metadata.set('key', song.key);
  metadata.set('tempo', song.tempo?.toString());
  const replaceWriters =
    metadata.get('composer') !== undefined &&
    (oversized.has('composer') || (original.writer ?? '') !== song.writer);
  const source = chart.replaceAll(
    /([^\r\n]+)(\r\n?|\n|$)/gu,
    (row, line: string, newline: string) => {
      const item = directive(line);
      if (!item) {
        return row;
      }
      const name = writers.has(item.name) ? 'composer' : item.name;
      const value = metadata.get(name);
      // The writer field combines all author directives. Replace the whole group on edit.
      if (name === 'composer' && replaceWriters && !value) {
        return '';
      }
      if (value === undefined) {
        return row;
      }
      // Later key changes belong to the music.
      metadata.delete(name);
      if (
        item.value === value ||
        (name === 'key' && original.key === song.key) ||
        (name === 'composer' && original.writer === song.writer)
      ) {
        return row;
      }
      if (item.value) {
        const start = line.lastIndexOf(item.value);
        return `${line.slice(0, start)}${cleanValue(value)}${row.slice(start + item.value.length)}`;
      }
      return format(item.name, value) + newline;
    },
  );
  const headers = [...metadata].flatMap(([name, value]) => (value ? [format(name, value)] : []));
  return { headers, source };
}

// Export the original key, independent of the player's personal view.
export function exportChordPro(song: SongFields) {
  const { headers, source } = writeMetadata({ chart: song.chart, song });
  return [...headers, source].join(song.chart.match(/\r\n?|\n/u)?.[0] ?? '\n');
}

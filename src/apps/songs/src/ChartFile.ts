import { isChord, parseKey } from './Chart';
import { directive } from './ChordPro';
import type { SongFields } from './contracts';
import { maxCreditsLength, maxDetailLength, maxMeterLength, maxTempo, minTempo } from './Limits';

const writers = new Set(['writer', 'author', 'composer', 'lyricist']);

export function chartMetadata(chart: string) {
  const values = new Map<string, string>();
  const authors = new Set<string>();
  for (const line of chart.split(/\r\n?|\n/u)) {
    const item = directive(line);
    if (!item?.value) {
      continue;
    }
    if (writers.has(item.name)) {
      authors.add(item.value);
    }
    if (!values.has(item.name)) {
      values.set(item.name, item.value);
    }
  }
  const fields: Partial<SongFields> = {};
  const tempo = Number(values.get('tempo'));
  const key = parseKey(values.get('key') ?? '');
  if (Number.isInteger(tempo) && tempo >= minTempo && tempo <= maxTempo) {
    fields.tempo = tempo;
  }
  if (key) {
    fields.key = key;
  }
  const text = {
    title: values.get('title'),
    writer: [...authors].join(', '),
    artist: values.get('artist'),
    credits: values.get('copyright'),
    language: values.get('language'),
    source: values.get('source'),
    meter: values.get('time'),
    arrangement: values.get('subtitle'),
  };
  const limits = new Map([
    ['meter', maxMeterLength],
    ['credits', maxCreditsLength],
  ]);
  for (const field of [
    'title',
    'writer',
    'artist',
    'credits',
    'language',
    'source',
    'meter',
    'arrangement',
  ] as const) {
    const value = text[field];
    const maxLength = limits.get(field) ?? maxDetailLength;
    if (value && value.length <= maxLength) {
      fields[field] = value;
    }
  }
  return {
    fields,
    capo: values.get('capo'),
    duration: values.get('duration'),
    tags: [
      ...new Set(
        (values.get('tags') ?? values.get('keywords') ?? '')
          .split(',')
          .map((tag) => tag.trim())
          .filter(Boolean),
      ),
    ],
    unsupportedKey: key ? undefined : values.get('key'),
  };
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

// Update only the first matching directive. Later key changes belong to the music.
export function writeMetadata(chart: string, song: ChartFields) {
  const original = chartMetadata(chart).fields;
  const metadata = new Map([
    ['title', song.title],
    ['subtitle', song.arrangement],
    ['artist', song.artist],
    ['composer', song.writer],
    ['copyright', song.credits],
    ['language', song.language],
    ['source', song.source],
    ['key', song.key],
    ['tempo', song.tempo?.toString()],
    ['time', song.meter],
  ]);
  const source = chart.replaceAll(/[^\r\n]+/gu, (line) => {
    const item = directive(line);
    if (!item) {
      return line;
    }
    const name = writers.has(item.name) ? 'composer' : item.name;
    const value = metadata.get(name);
    if (value === undefined) {
      return line;
    }
    metadata.delete(name);
    if (
      item.value === value ||
      (name === 'key' && original.key === song.key) ||
      (name === 'composer' && original.writer === song.writer)
    ) {
      return line;
    }
    if (item.value) {
      const start = line.lastIndexOf(item.value);
      return `${line.slice(0, start)}${cleanValue(value)}${line.slice(start + item.value.length)}`;
    }
    return format(item.name, value);
  });
  const headers = [...metadata].flatMap(([name, value]) => (value ? [format(name, value)] : []));
  return { headers, source };
}

// Export the original key, independent of the player's personal view.
export function exportChordPro(song: SongFields) {
  const { headers, source } = writeMetadata(song.chart, song);
  return [...headers, source].join(song.chart.match(/\r\n?|\n/u)?.[0] ?? '\n');
}

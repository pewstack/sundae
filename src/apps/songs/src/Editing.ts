import * as z from 'zod';
import { chartMetadata, textDirectives, writeMetadata } from './ChartFile';
import type { Song, SongEdit } from './contracts';
import { maxCcliLength, maxChartLength, maxDetailLength } from './Limits';
import { songEditSchema } from './validations';

const recoverySchema = songEditSchema.extend({
  title: z.string().max(maxDetailLength),
  arrangement: z.string().max(maxDetailLength),
  chart: z.string().max(maxChartLength),
  ccli: z.string().max(maxCcliLength).optional(),
  tempo: z.string(),
  inherited: songEditSchema
    .pick({
      title: true,
      writer: true,
      artist: true,
      language: true,
      credits: true,
      source: true,
      ccli: true,
    })
    .optional(),
});

export type Edit = z.infer<typeof recoverySchema>;

export function newEdit(options: {
  song?: Song;
  addArrangement?: boolean;
  defaultName: string;
}): Edit {
  const { song, addArrangement } = options;
  if (song) {
    // Another arrangement may have published new shared details since this chart was written.
    const { title, writer, artist, language, credits, source } = song;
    const shared = { title, writer, artist, language, credits, source, ccli: song.ccli ?? '' };
    return {
      id: addArrangement ? crypto.randomUUID() : song.id,
      songId: song.songId,
      version: song.version,
      ...shared,
      ...(addArrangement && { inherited: shared }),
      chart: writeMetadata({ chart: song.chart, song: shared }).source,
      arrangement: addArrangement ? '' : song.arrangement,
      key: song.key,
      tempo: String(song.tempo),
      meter: song.meter,
    };
  }
  return {
    id: crypto.randomUUID(),
    songId: crypto.randomUUID(),
    version: 0,
    title: '',
    writer: '',
    artist: '',
    language: '',
    credits: '',
    ccli: '',
    source: '',
    chart: '',
    arrangement: options.defaultName,
    key: 'G',
    tempo: '84',
    meter: '4/4',
  };
}

export function importChart(edit: Edit, chart: string) {
  const { fields } = chartMetadata(chart);
  return {
    ...edit,
    title: edit.title || (fields.title ?? ''),
    writer: edit.writer || (fields.writer ?? ''),
    artist: edit.artist || (fields.artist ?? ''),
    ccli: (edit.ccli ?? '') || (fields.ccli ?? ''),
    credits: edit.credits || (fields.credits ?? ''),
    source: edit.source || (fields.source ?? ''),
    language: edit.language || (fields.language ?? ''),
    arrangement: fields.arrangement ?? edit.arrangement,
    key: fields.key ?? edit.key,
    tempo: String(fields.tempo ?? edit.tempo),
    meter: fields.meter ?? edit.meter,
    chart,
  };
}

const textFields = textDirectives.map(([, field]) => field);

// Keep only details changed together with the chart, leaving later form edits alone.
export function reverseChartEdit(edit: Edit, change: Partial<Edit>) {
  const previous: Partial<Edit> = { chart: edit.chart };
  for (const field of [...textFields, 'tempo'] as const) {
    if (change[field] !== undefined && change[field] !== edit[field]) {
      previous[field] = edit[field];
    }
  }
  if (change.key !== undefined && change.key !== edit.key) {
    previous.key = edit.key;
  }
  return previous;
}

// The source editor normalizes CRLF to LF. Preserve the imported file's line endings.
export function editSource(edit: Edit, value: string): Partial<Edit> {
  const newline = edit.chart.match(/\r\n?|\n/u)?.[0] ?? '\n';
  const chart = value.replaceAll(/\r\n?|\n/gu, newline);
  const previous = chartMetadata(edit.chart).fields;
  const { fields, oversized } = chartMetadata(chart);
  const patch: Partial<Edit> = { chart };
  for (const [name, key] of textDirectives) {
    if (fields[key] === previous[key] || oversized.has(name)) {
      continue;
    }
    if (fields[key] !== undefined) {
      patch[key] = fields[key];
    } else if (
      key !== 'title' &&
      key !== 'arrangement' &&
      edit[key] === previous[key] &&
      (key === 'meter' || edit[key] !== edit.inherited?.[key])
    ) {
      patch[key] = '';
    }
  }
  if (fields.key && fields.key !== previous.key) {
    patch.key = fields.key;
  }
  if (fields.tempo && fields.tempo !== previous.tempo) {
    patch.tempo = String(fields.tempo);
  }
  return patch;
}

export function recoverEdit(raw: string, initial: Edit): Edit | undefined {
  const result = recoverySchema.safeParse(JSON.parse(raw));
  if (!result.success) {
    return undefined;
  }
  const recovered = result.data;
  if (
    initial.version &&
    (initial.songId !== recovered.songId || (initial.arrangement && initial.id !== recovered.id))
  ) {
    return undefined;
  }
  return recovered;
}

export function finishedEdit(edit: Edit): SongEdit {
  const { inherited: _inherited, ...song } = edit;
  return { ...song, tempo: Number(edit.tempo) };
}

import * as z from 'zod';
import { chartMetadata } from './ChartFile';
import type { Song, SongEdit } from './contracts';
import { maxChartLength, maxDetailLength } from './Limits';
import { songEditSchema } from './validations';

const recoverySchema = songEditSchema.extend({
  arrangement: z.string().max(maxDetailLength),
  chart: z.string().max(maxChartLength),
  tempo: z.string(),
});

export type Edit = z.infer<typeof recoverySchema>;

export function newEdit(options: {
  song?: Song;
  draft: boolean;
  addArrangement?: boolean;
  defaultName: string;
}): Edit {
  const { song, draft, addArrangement } = options;
  if (song) {
    return {
      id: addArrangement ? crypto.randomUUID() : song.id,
      songId: song.songId,
      version: song.version,
      title: song.title,
      writer: song.writer,
      artist: song.artist,
      language: song.language,
      credits: song.credits,
      source: song.source,
      chart: song.chart,
      arrangement: addArrangement ? '' : song.arrangement,
      key: song.key,
      tempo: String(song.tempo),
      meter: song.meter,
    };
  }
  const id = crypto.randomUUID();
  return {
    id,
    songId: draft ? id : crypto.randomUUID(),
    version: 0,
    title: '',
    writer: '',
    artist: '',
    language: '',
    credits: '',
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

// The source editor normalizes CRLF to LF. Preserve the imported file's line endings.
export function editSource(edit: Edit, value: string): Partial<Edit> {
  const newline = edit.chart.match(/\r\n?|\n/u)?.[0] ?? '\n';
  const chart = value.replaceAll(/\r\n?|\n/gu, newline);
  const previous = chartMetadata(edit.chart).fields;
  const { fields } = chartMetadata(chart);
  const patch: Partial<Edit> = { chart };
  for (const key of [
    'title',
    'writer',
    'artist',
    'language',
    'source',
    'credits',
    'meter',
    'arrangement',
  ] as const) {
    if (fields[key] !== undefined && fields[key] !== previous[key]) {
      patch[key] = fields[key];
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
  return { ...edit, tempo: Number(edit.tempo) };
}

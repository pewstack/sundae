import * as z from 'zod';
import { keys } from '../Chart';
import type { SongsChange } from '../contracts';
import {
  maxChartLength,
  maxCreditsLength,
  maxDetailLength,
  maxMeterLength,
  maxSetEntries,
  maxTempo,
  minTempo,
} from '../Limits';

// PostgreSQL text and JSONB reject NUL and unpaired surrogates. Never "repair" a chart.
const text = (length: number) =>
  z
    .string()
    .max(length)
    .refine((value) => !value.includes('\0') && value.isWellFormed());

const detail = text(maxDetailLength).trim();
const title = detail.min(1);
const version = z.int32().nonnegative();
const id = z.uuid();
const key = z.enum(keys);

export const songEditSchema = z.object({
  id,
  songId: id,
  version,
  title: detail,
  writer: detail,
  artist: detail,
  language: detail,
  credits: text(maxCreditsLength).trim(),
  source: detail,
  chart: text(maxChartLength).refine((value) => Boolean(value.trim())),
  arrangement: detail.min(1),
  key,
  tempo: z.int().min(minTempo).max(maxTempo),
  meter: text(maxMeterLength).trim(),
});

const set = z.object({
  id,
  title,
  version,
  entries: z
    .array(z.object({ id, revisionId: id, key }))
    .max(maxSetEntries)
    .refine((items) => new Set(items.map((entry) => entry.id)).size === items.length),
});

const preferences = z.object({
  chords: z.boolean(),
  large: z.boolean(),
  capos: z.record(id, z.int().min(0).max(11)),
  favorites: z.array(id).optional(),
});

export const songsChangeSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('draft'),
    song: songEditSchema.refine((value) => value.id === value.songId),
  }),
  z.object({ type: z.literal('publish'), song: songEditSchema.extend({ title }) }),
  z.object({
    type: z.literal('copy'),
    id,
    version: version.positive(),
    songId: id,
    arrangementId: id,
    title,
  }),
  z.object({
    type: z.literal('archive'),
    songId: id,
    version: version.positive(),
    archived: z.boolean(),
  }),
  z.object({ type: z.literal('set'), set }),
  z.object({ type: z.literal('preferences'), preferences }),
]) satisfies z.ZodType<SongsChange>;

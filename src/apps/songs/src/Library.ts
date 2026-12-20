import * as z from 'zod';
import { keys } from './Chart';

const songSchema = z.object({
  id: z.string(),
  title: z.string(),
  writer: z.string(),
  chart: z.string(),
  key: z.enum(keys),
  tempo: z.number().int().min(30).max(300),
  arrangement: z.string(),
  revision: z.number().int(),
});

const entrySchema = z.object({
  id: z.string(),
  songId: z.string(),
  key: z.enum(keys),
  snapshot: songSchema.optional(),
});

const setSchema = z.object({
  id: z.string(),
  title: z.string(),
  entries: z.array(entrySchema),
});

export const collectionSchema = z.object({
  library: z.array(songSchema),
  drafts: z.array(songSchema),
  sets: z.array(setSchema),
});

export type Song = z.infer<typeof songSchema>;
export type Setlist = z.infer<typeof setSchema>;
export type Collection = z.infer<typeof collectionSchema>;

export function saveRecord<T extends { id: string }>(records: T[], record: T) {
  return records.some((item) => item.id === record.id)
    ? records.map((item) => (item.id === record.id ? record : item))
    : [record, ...records];
}

// Prepared sets refer to the original, localized samples. New entries freeze the chosen revision.
export function setSongs(set: Setlist, samples: Song[]) {
  return set.entries.flatMap((entry) => {
    const song = entry.snapshot ?? samples.find((item) => item.id === entry.songId);
    return song ? [{ song, id: entry.id, key: entry.key, snippet: song.writer }] : [];
  });
}

export function addToSet(set: Setlist, song: Song) {
  const entry = { id: crypto.randomUUID(), songId: song.id, key: song.key, snapshot: song };
  return { ...set, entries: [...set.entries, entry] };
}

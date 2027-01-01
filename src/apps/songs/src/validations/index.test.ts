import { describe, expect, it } from 'vitest';
import type { SongEdit } from '../contracts';
import { maxChartLength, maxSequenceLength } from '../Limits';
import { songsChangeSchema } from './index';

const id = crypto.randomUUID();
const song: SongEdit = {
  id,
  songId: id,
  version: 0,
  title: 'The river',
  artist: '',
  writer: '',
  credits: '',
  source: '',
  language: 'fr',
  chart: '  {unknown: test}\r\n[D]Lu[A]mière\n',
  tempo: 84,
  arrangement: 'Acoustic',
  key: 'D',
  meter: '4/4',
};

describe('Songs changes', () => {
  it('preserves imported source and strips caller-supplied authorship', () => {
    const data = songsChangeSchema.parse({
      type: 'publish',
      song: { ...song, authorId: 'other', publishedBy: 'Someone', archived: true },
    });

    expect(data).toStrictEqual({ type: 'publish', song });
  });

  it.each([
    { title: ' ' },
    { chart: ' ' },
    { chart: '{title: Dawn}\n{key: D}\n{tags: Morning}' },
    { chart: '# Verse 1\n{soc}\n  \n{eoc}' },
    { chart: 'bad\0text' },
    { chart: 'x'.repeat(maxChartLength + 1) },
    { tempo: 301 },
    { meter: 'x'.repeat(21) },
    { key: 'unknown' },
    { version: -1 },
    { version: 1.5 },
    { arrangement: ' ' },
  ])('rejects invalid publication fields in case %#', (fields) => {
    expect(
      songsChangeSchema.safeParse({ type: 'publish', song: { ...song, ...fields } }).success,
    ).toBeFalsy();
  });

  it('defaults to private and ignores caller-supplied collection ownership', () => {
    const collection = { id, title: 'Friday', version: 0, entries: [] };

    expect(
      songsChangeSchema.parse({
        type: 'collection',
        collection: { ...collection, ownerId: 'other', isOwner: true },
      }),
    ).toStrictEqual({ type: 'collection', collection: { ...collection, isPublic: false } });
    expect(
      songsChangeSchema.safeParse({
        type: 'collection',
        collection: { ...collection, isPublic: 'false' },
      }).success,
    ).toBeFalsy();
  });

  it.each([
    { sequence: [1, 0, 1], valid: true },
    { sequence: [], valid: false },
    { sequence: [-1], valid: false },
    { sequence: [0.5], valid: false },
    { sequence: ['1'], valid: false },
    { sequence: Array.from({ length: maxSequenceLength + 1 }, () => 0), valid: false },
  ])(
    'accepts only bounded lists of nonnegative section indexes in case %#',
    ({ sequence, valid }) => {
      expect(
        songsChangeSchema.safeParse({
          type: 'collection',
          collection: {
            id,
            title: 'Friday',
            version: 1,
            entries: [{ id, revisionId: id, key: 'G', sequence }],
          },
        }).success,
      ).toBe(valid);
    },
  );

  it('accepts only a collection ID and an existing version for ownership claims', () => {
    const claim = { type: 'claimCollection', collectionId: id, version: 1 };

    expect(
      songsChangeSchema.parse({ ...claim, ownerId: 'other', isPublic: false, canClaim: true }),
    ).toStrictEqual(claim);
    expect(songsChangeSchema.safeParse({ ...claim, version: 0 }).success).toBeFalsy();
    expect(songsChangeSchema.safeParse({ ...claim, collectionId: 'bad' }).success).toBeFalsy();
  });

  it('requires an existing version and a revision for a collection append', () => {
    const append = {
      type: 'appendEntry',
      collectionId: id,
      version: 1,
      revisionId: crypto.randomUUID(),
    };

    expect(songsChangeSchema.parse({ ...append, entries: [], key: 'G' })).toStrictEqual(append);
    expect(songsChangeSchema.safeParse({ ...append, version: 0 }).success).toBeFalsy();
    expect(songsChangeSchema.safeParse({ ...append, revisionId: 'bad' }).success).toBeFalsy();
  });

  it('rejects duplicate appearance identifiers while accepting repeated revisions', () => {
    const entry = { id, revisionId: crypto.randomUUID(), key: 'G' };
    const collection = {
      id: crypto.randomUUID(),
      version: 0,
      title: 'Friday',
      entries: [entry, entry],
    };

    expect(songsChangeSchema.safeParse({ type: 'collection', collection }).success).toBeFalsy();

    collection.entries[1] = { ...entry, id: crypto.randomUUID() };

    expect(songsChangeSchema.safeParse({ type: 'collection', collection }).success).toBeTruthy();
  });

  it.each([
    { setting: 'capo', id, value: 12 },
    { setting: 'capo', id: 'bad', value: 1 },
    { setting: 'favorite', songId: 'bad', value: true },
    { setting: 'chords', value: 1 },
    { setting: 'large', value: 'false' },
    { setting: 'other', value: true },
  ])('rejects invalid preference changes in case %#', (edit) => {
    expect(songsChangeSchema.safeParse({ type: 'preferences', edit }).success).toBeFalsy();
  });
});

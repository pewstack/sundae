import { describe, expect, it } from 'vitest';
import type { Collection } from './contracts';
import { maxCollectionEntries } from './Limits';
import { changeEntry, createCollection } from './Rehearsal';

const friday: Collection = {
  id: 'friday',
  title: 'Friday',
  isPublic: true,
  isOwner: false,
  canClaim: true,
  version: 3,
  entries: [
    { id: 'first', key: 'G', revisionId: 'published' },
    { id: 'second', key: 'A', revisionId: 'published' },
  ],
};

describe(createCollection, () => {
  it('creates a private collection by default', () => {
    const collection = createCollection({ title: 'Morning' });

    expect(collection).toMatchObject({ isPublic: false, isOwner: true, entries: [] });
    expect(collection.id).not.toBe(createCollection({ title: 'Morning' }).id);
  });

  it('duplicates a collection with new occurrence IDs and the rehearsed revisions and keys', () => {
    const copy = createCollection({ title: 'Saturday', original: friday });

    expect(copy).toMatchObject({
      title: 'Saturday',
      isPublic: false,
      isOwner: true,
      canClaim: false,
      version: 0,
      entries: [
        { key: 'G', revisionId: 'published' },
        { key: 'A', revisionId: 'published' },
      ],
    });

    const ids = [
      friday.id,
      copy.id,
      ...friday.entries.map((entry) => entry.id),
      ...copy.entries.map((entry) => entry.id),
    ];

    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe(changeEntry, () => {
  it('keeps section order independent across entries, repeats and collection copies', () => {
    const sequence = [1, 0, 1];
    const edited = changeEntry(friday, { id: 'first', type: 'sequence', sequence });

    expect(edited.entries[1]).toBe(friday.entries[1]);

    const copy = createCollection({ title: 'Saturday', original: edited });
    const repeated = changeEntry(edited, { id: 'first', type: 'repeat' });
    const reset = changeEntry(repeated, { id: 'first', type: 'sequence' });

    expect(reset.entries[0]).toStrictEqual(friday.entries[0]);
    expect(reset.entries[1]?.sequence).toStrictEqual(sequence);
    expect(copy.entries[0]?.sequence).toStrictEqual(sequence);
    expect(edited.entries[0]?.sequence).toStrictEqual(sequence);
  });

  it('retains the order for identical charts and clears it when the source changes', () => {
    const sequence = [1, 0, 1];
    const edited = changeEntry(friday, { id: 'first', type: 'sequence', sequence });
    const originalChart = '# Verse\nMorning\n# Chorus\nLight';
    const adopt = (chart: string) =>
      changeEntry(edited, {
        id: 'first',
        type: 'version',
        originalChart,
        revision: { revisionId: 'updated', key: 'G', chart },
      });

    expect(adopt(originalChart).entries[0]?.sequence).toStrictEqual(sequence);
    expect(adopt('# Chorus\nLight\n# Verse\nMorning').entries[0]).not.toHaveProperty('sequence');
    expect(adopt('Morning').entries[0]).not.toHaveProperty('sequence');
  });

  it('preserves the performance key when adopting a revision for one appearance', () => {
    const changed = changeEntry(friday, {
      id: 'second',
      type: 'version',
      originalChart: 'Morning',
      revision: { revisionId: 'updated', key: 'D', chart: 'Morning' },
    });

    expect(changed.entries).toStrictEqual([
      friday.entries[0],
      { id: 'second', key: 'A', revisionId: 'updated' },
    ]);
    expect(friday.entries[1]?.revisionId).toBe('published');
    expect(changed.version).toBe(friday.version);
  });

  it('takes the new key when a different arrangement changes from major to minor', () => {
    const changed = changeEntry(friday, {
      id: 'second',
      type: 'version',
      originalChart: 'Morning',
      revision: { revisionId: 'minor', key: 'Dm', chart: 'Evening' },
    });

    expect(changed.entries[1]?.key).toBe('Dm');
  });

  it('repeats the chosen version immediately after its original', () => {
    const changed = changeEntry(friday, { id: 'first', type: 'repeat' });
    const [, duplicate] = changed.entries;

    expect(duplicate).toMatchObject({ key: 'G', revisionId: 'published' });
    expect(duplicate?.id).not.toBe('first');
    expect(changed.entries[2]).toStrictEqual(friday.entries[1]);
    expect(friday.entries).toHaveLength(2);
  });

  it('moves and removes individual appearances without changing their identities', () => {
    const moved = changeEntry(friday, { id: 'first', type: 'down' });

    expect(moved.entries).toStrictEqual(friday.entries.toReversed());
    expect(changeEntry(moved, { id: 'first', type: 'up' })).toStrictEqual(friday);
    expect(changeEntry(moved, { id: 'first', type: 'remove' }).entries).toStrictEqual([
      friday.entries[1],
    ]);
  });

  it('ignores stale IDs and moves outside the sequence', () => {
    expect(changeEntry(friday, { id: 'missing', type: 'remove' })).toBe(friday);
    expect(changeEntry(friday, { id: 'first', type: 'up' })).toBe(friday);
    expect(changeEntry(friday, { id: 'second', type: 'down' })).toBe(friday);
  });

  it('prevents repeating a song in a full collection', () => {
    const full = {
      ...friday,
      entries: Array.from({ length: maxCollectionEntries }, (_, index) => ({
        id: String(index),
        key: 'G' as const,
        revisionId: 'same',
      })),
    };

    expect(changeEntry(full, { id: '1', type: 'repeat' })).toBe(full);
  });
});

import type { Key } from './Chart';
import type { Collection, Song } from './contracts';
import { maxCollectionEntries } from './Limits';

export function createCollection(options: {
  title: string;
  isPublic?: boolean;
  original?: Collection;
}): Collection {
  const { title, isPublic = false, original } = options;
  return {
    id: crypto.randomUUID(),
    version: 0,
    title,
    isPublic,
    isOwner: true,
    canClaim: false,
    entries: original?.entries.map((entry) => ({ ...entry, id: crypto.randomUUID() })) ?? [],
  };
}

export function revisionKey(performance: Key, original: Key) {
  return performance.endsWith('m') === original.endsWith('m') ? performance : original;
}

type EntryChange = { id: string } & (
  | { type: 'up' | 'down' | 'repeat' | 'remove' }
  | { type: 'version'; revision: Pick<Song, 'revisionId' | 'key' | 'chart'>; originalChart: string }
  | { type: 'sequence'; sequence?: readonly number[] }
);

export function changeEntry(collection: Collection, change: EntryChange) {
  const index = collection.entries.findIndex((entry) => entry.id === change.id);
  const entry = collection.entries[index];
  if (!entry) {
    return collection;
  }
  const entries = [...collection.entries];
  switch (change.type) {
    case 'remove': {
      entries.splice(index, 1);
      break;
    }
    case 'sequence': {
      const updated = { ...entry };
      if (change.sequence) {
        updated.sequence = change.sequence;
      } else {
        delete updated.sequence;
      }
      entries[index] = updated;
      break;
    }
    case 'version': {
      entries[index] = {
        id: entry.id,
        revisionId: change.revision.revisionId,
        key: revisionKey(entry.key, change.revision.key),
        ...(entry.sequence &&
          change.originalChart === change.revision.chart && {
            sequence: entry.sequence,
          }),
      };
      break;
    }
    case 'repeat': {
      if (entries.length >= maxCollectionEntries) {
        return collection;
      }
      entries.splice(index + 1, 0, { ...entry, id: crypto.randomUUID() });
      break;
    }
    case 'up':
    case 'down': {
      const target = index + (change.type === 'up' ? -1 : 1);
      if (!entries[target]) {
        return collection;
      }
      entries.splice(index, 1);
      entries.splice(target, 0, entry);
      break;
    }
    default: {
      return collection;
    }
  }
  return { ...collection, entries };
}

import type { Key } from './Chart';
import type { Collection, Song } from './contracts';
import { maxCollectionEntries } from './Limits';

export function collectionVisibility(collection?: Collection): 'private' | 'locked' | 'public' {
  if (!collection?.isPublic) {
    return 'private';
  }
  return collection.isLocked ? 'locked' : 'public';
}

export function createCollection(options: {
  title: string;
  isPublic?: boolean;
  isLocked?: boolean;
  original?: Collection;
}): Collection {
  const { title, isPublic = false, original } = options;
  return {
    id: crypto.randomUUID(),
    version: 0,
    title,
    isPublic,
    isLocked: isPublic && (options.isLocked ?? false),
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
  | { type: 'version'; revision: Pick<Song, 'revisionId' | 'key'> }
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
    case 'version': {
      entries[index] = {
        ...entry,
        revisionId: change.revision.revisionId,
        key: revisionKey(entry.key, change.revision.key),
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

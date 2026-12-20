import type { Key } from './Chart';
import type { Setlist, Song } from './contracts';
import { maxSetEntries } from './Limits';

export function createSet(title: string, original?: Setlist): Setlist {
  return {
    id: crypto.randomUUID(),
    version: 0,
    title,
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

export function changeEntry(set: Setlist, change: EntryChange) {
  const index = set.entries.findIndex((entry) => entry.id === change.id);
  const entry = set.entries[index];
  if (!entry) {
    return set;
  }
  const entries = [...set.entries];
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
      if (entries.length >= maxSetEntries) {
        return set;
      }
      entries.splice(index + 1, 0, { ...entry, id: crypto.randomUUID() });
      break;
    }
    case 'up':
    case 'down': {
      const target = index + (change.type === 'up' ? -1 : 1);
      if (!entries[target]) {
        return set;
      }
      entries.splice(index, 1);
      entries.splice(target, 0, entry);
      break;
    }
    default: {
      return set;
    }
  }
  return { ...set, entries };
}

import { useState, useSyncExternalStore } from 'react';
import { collectionSchema, saveRecord } from '../../Library';
import type { Collection } from '../../Library';
import { useSamples } from '../useSamples';

function subscribe(notify: () => void) {
  window.addEventListener('storage', notify);
  window.addEventListener('songs-changed', notify);
  return () => {
    window.removeEventListener('storage', notify);
    window.removeEventListener('songs-changed', notify);
  };
}

function read(key?: string) {
  try {
    return key ? localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function parse(raw: string | null) {
  if (raw) {
    try {
      return collectionSchema.safeParse(JSON.parse(raw)).data;
    } catch {
      return null;
    }
  }
  return { library: [], drafts: [], sets: [] };
}

function mergeRecords<T extends { id: string }>(originals: T[], changes: T[]) {
  let records = originals;
  for (const change of changes.toReversed()) {
    records = saveRecord(records, change);
  }
  return records;
}

export function useCollection(storageKey?: string) {
  const samples = useSamples();
  const [temporary, setTemporary] = useState<Collection>();
  const raw = useSyncExternalStore(
    subscribe,
    () => read(storageKey),
    () => null,
  );
  const stored = parse(raw);
  const changes = temporary ?? stored ?? { library: [], drafts: [], sets: [] };

  function update(patch: Partial<Collection>) {
    const next = { ...changes, ...patch };
    if (storageKey) {
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
        setTemporary(undefined);
        window.dispatchEvent(new Event('songs-changed'));
        return;
      } catch {
        // Allow rehearsal to continue when storage is disabled or full.
      }
    }
    setTemporary(next);
  }

  return {
    samples: samples.songs,
    library: mergeRecords(samples.songs, changes.library),
    drafts: changes.drafts,
    sets: mergeRecords(samples.sets, changes.sets),
    changes,
    update,
    storageError: Boolean(storageKey && (temporary ?? !stored)),
  };
}

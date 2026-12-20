import type { Collection, Song, SongsActions, SongsSnapshot } from '../src/contracts';

function replace<T extends { id: string }>(items: T[], next: T) {
  return [next, ...items.filter((item) => item.id !== next.id)];
}

// Keep the fictional Storybook library entirely in the preview.
export function sampleActions(options: {
  songs: Song[];
  collections: Collection[];
  canEdit: boolean;
}): SongsActions {
  const { songs, collections, canEdit } = options;
  let snapshot: SongsSnapshot = {
    library: songs,
    collections,
    history: [],
    preferences: { chords: true, large: false, capos: {} },
  };
  const read = async () => await Promise.resolve({ status: 'ok' as const, snapshot, canEdit });
  return {
    read,
    verify: async () => await Promise.resolve(true),
    async change(change) {
      switch (change.type) {
        case 'collection': {
          const previous = snapshot.collections.find((item) => item.id === change.collection.id);
          const collection = { ...change.collection, isOwner: previous?.isOwner ?? true };
          snapshot = { ...snapshot, collections: replace(snapshot.collections, collection) };
          break;
        }
        case 'preferences': {
          snapshot = { ...snapshot, preferences: change.preferences };
          break;
        }
        case 'archive': {
          const library = snapshot.library.map((item) =>
            item.songId === change.songId ? { ...item, archived: change.archived } : item,
          );
          snapshot = { ...snapshot, library };
          break;
        }
        case 'publish': {
          const edit = change.song;
          const previous = snapshot.library.find((item) => item.id === edit.id);
          const song: Song = {
            ...edit,
            revisionId: crypto.randomUUID(),
            revision: (previous?.revision ?? 0) + 1,
            version: edit.version + 1,
            archived: false,
            publishedAt: new Date().toISOString(),
            publishedBy: edit.writer,
          };
          snapshot = {
            ...snapshot,
            library: replace(snapshot.library, song),
            history: previous ? [previous, ...snapshot.history] : snapshot.history,
          };
          break;
        }
        default: {
          return { status: 'invalid' };
        }
      }
      return await read();
    },
  };
}

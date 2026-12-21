import type { Collection, Song, SongsActions, SongsSnapshot } from '../src/contracts';
import { applyPreference, defaultPreferences } from '../src/Preferences';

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
    preferences: defaultPreferences,
  };
  const read = async () => await Promise.resolve({ status: 'ok' as const, snapshot, canEdit });
  return {
    read,
    verifyChart: async () => await Promise.resolve('ok' as const),
    verify: async () =>
      await Promise.resolve({
        publicCollectionIds: snapshot.collections
          .filter((item) => item.isPublic)
          .map((item) => item.id),
      }),
    async change(change) {
      switch (change.type) {
        case 'collection': {
          const previous = snapshot.collections.find((item) => item.id === change.collection.id);
          const collection = {
            ...change.collection,
            isOwner: previous?.isOwner ?? true,
            canClaim: previous?.canClaim ?? false,
          };
          snapshot = { ...snapshot, collections: replace(snapshot.collections, collection) };
          break;
        }
        case 'claimCollection': {
          const current = snapshot.collections.find((item) => item.id === change.collectionId);
          if (!canEdit || !current?.canClaim || current.version !== change.version) {
            return { status: 'conflict' };
          }
          const collection = {
            ...current,
            isOwner: true,
            canClaim: false,
            version: change.version + 1,
          };
          snapshot = { ...snapshot, collections: replace(snapshot.collections, collection) };
          break;
        }
        case 'preferences': {
          const preferences = applyPreference(snapshot.preferences, change.edit);
          snapshot = { ...snapshot, preferences };
          return { status: 'preferences', canEdit, preferences };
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

import type { Collection, Setlist, Song, SongsActions } from '../src/contracts';

function replace<T extends { id: string }>(items: T[], next: T) {
  return [next, ...items.filter((item) => item.id !== next.id)];
}

// Keep the fictional Storybook library entirely in the preview.
export function sampleActions(options: {
  songs: Song[];
  sets: Setlist[];
  canEdit: boolean;
}): SongsActions {
  const { songs, sets, canEdit } = options;
  let collection: Collection = {
    library: songs,
    sets,
    drafts: [],
    history: [],
    preferences: { chords: true, large: false, capos: {} },
  };
  const read = async () => await Promise.resolve({ status: 'ok' as const, collection, canEdit });
  return {
    read,
    verify: async () => await Promise.resolve(true),
    async change(change) {
      switch (change.type) {
        case 'set': {
          collection = { ...collection, sets: replace(collection.sets, change.set) };
          break;
        }
        case 'preferences': {
          collection = { ...collection, preferences: change.preferences };
          break;
        }
        case 'archive': {
          const library = collection.library.map((item) =>
            item.songId === change.songId ? { ...item, archived: change.archived } : item,
          );
          collection = { ...collection, library };
          break;
        }
        case 'draft':
        case 'copy':
        case 'publish': {
          const list = change.type === 'draft' ? 'drafts' : 'library';
          const edit =
            change.type === 'copy'
              ? collection.drafts.find((item) => item.id === change.id)
              : change.song;
          if (!edit) {
            break;
          }
          const id = change.type === 'copy' ? change.arrangementId : edit.id;
          const previous = collection[list].find((item) => item.id === id);
          const song: Song = {
            ...edit,
            id,
            songId: change.type === 'copy' ? change.songId : edit.songId,
            title: change.type === 'copy' ? change.title : edit.title,
            revisionId: crypto.randomUUID(),
            revision: (previous?.revision ?? 0) + 1,
            version: edit.version + 1,
            archived: false,
            publishedAt: new Date().toISOString(),
            publishedBy: edit.writer,
          };
          collection = {
            ...collection,
            [list]: replace(collection[list], song),
            history:
              previous && list === 'library'
                ? [previous, ...collection.history]
                : collection.history,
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

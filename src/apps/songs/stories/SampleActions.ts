import type {
  Collection,
  Song,
  SongLookup,
  SongLookupResult,
  SongsActions,
  SongsChange,
  SongsQuery,
} from '../src/contracts';
import {
  addToCollection,
  libraryMatches,
  libraryPage,
  pickerPage,
  selectedCollection,
} from '../src/Library';
import { maxCollectionEntries } from '../src/Limits';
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
  let snapshot = {
    library: songs,
    collections,
    history: new Array<Song>(),
    preferences: defaultPreferences,
  };
  function read(query: SongsQuery) {
    const { library, history, preferences } = snapshot;
    const visible = snapshot.collections;
    const versions = [...library, ...history];
    if (query.section === 'collections') {
      const current = selectedCollection(visible, query.collection);
      const pins = new Set(current?.entries.map((item) => item.revisionId));
      const charts = versions.filter((item) => pins.has(item.revisionId));
      return {
        status: 'ok' as const,
        canEdit,
        snapshot: { collections: visible, preferences, charts, pinnedIds: [], arrangements: [] },
      };
    }
    const rows = library.filter((item) => item.archived === Boolean(query.archived));
    const page = libraryPage({
      ...query,
      items: libraryMatches(rows, query.search),
      favorites: new Set(preferences.favorites),
    });
    const charts = rows.filter((item) => item.id === page.active?.id);
    const arrangements = rows.filter((item) => item.songId === page.active?.song.songId);
    const revisions = new Set(
      versions
        .filter((item) => item.songId === page.active?.song.songId)
        .map((item) => item.revisionId),
    );
    const summaries = visible.map((collection) => ({
      ...collection,
      entryCount: collection.entries.length,
      entries: collection.entries.filter((item) => revisions.has(item.revisionId)),
    }));
    const pins = summaries.flatMap((item) => item.entries.map((pin) => pin.revisionId));
    return {
      status: 'ok' as const,
      canEdit,
      snapshot: {
        collections: summaries,
        preferences,
        charts,
        page,
        arrangements,
        pinnedIds: [...new Set(pins)],
      },
    };
  }
  function lookup(query: SongLookup): SongLookupResult | null {
    const { library, history } = snapshot;
    const versions = [...library, ...history];
    const active = library.filter((item) => !item.archived);
    const { type } = query;
    switch (type) {
      case 'picker': {
        return { type, results: pickerPage(active, query) };
      }
      case 'titles': {
        return { type, titles: active.map((item) => item.title) };
      }
      case 'versions': {
        return {
          type,
          versions: versions.filter(
            (item) =>
              item.songId === query.songId &&
              (!query.arrangementId || item.id === query.arrangementId),
          ),
        };
      }
      case 'revision': {
        return { type, song: versions.find((item) => item.revisionId === query.revisionId) };
      }
      default: {
        return null;
      }
    }
  }
  function appendEntry(change: Extract<SongsChange, { type: 'appendEntry' }>) {
    if (!canEdit) {
      return 'unavailable';
    }
    const current = snapshot.collections.find((item) => item.id === change.collectionId);
    if (
      !current ||
      !(current.isOwner || current.isPublic) ||
      current.version !== change.version ||
      current.entries.length >= maxCollectionEntries
    ) {
      return 'conflict';
    }
    const chart = lookup({ type: 'revision', revisionId: change.revisionId });
    if (chart?.type !== 'revision' || !chart.song) {
      return 'invalid';
    }
    const collection = addToCollection({ ...current, version: change.version + 1 }, chart.song);
    snapshot = { ...snapshot, collections: replace(snapshot.collections, collection) };
    return 'ok';
  }
  return {
    read: async (query) => await Promise.resolve(read(query)),
    lookup: async (query) => await Promise.resolve(lookup(query)),
    verifyChart: async () => await Promise.resolve('ok' as const),
    verify: async () =>
      await Promise.resolve({
        publicCollectionIds: snapshot.collections
          .filter((item) => item.isPublic)
          .map((item) => item.id),
      }),
    async change(change, query) {
      switch (change.type) {
        case 'collection': {
          const previous = snapshot.collections.find((item) => item.id === change.collection.id);
          const collection = {
            ...change.collection,
            version: change.collection.version + 1,
            isOwner: previous?.isOwner ?? true,
            canClaim: previous?.canClaim ?? false,
          };
          snapshot = { ...snapshot, collections: replace(snapshot.collections, collection) };
          break;
        }
        case 'appendEntry': {
          const status = appendEntry(change);
          if (status !== 'ok') {
            return { status };
          }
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
      return query === null ? { status: 'saved' } : await Promise.resolve(read(query));
    },
  };
}

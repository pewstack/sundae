import type {
  Collection,
  LibraryFilters,
  LibraryMatch,
  LibraryPage,
  PickerPage,
  Song,
  SongSummary,
  SongsSection,
  SongsSnapshot,
  SongsView,
} from './contracts';
import { findSongs } from './Search';

export const pageSize = 18;

export function collectionSongs(collection: Collection | undefined, revisions: Song[]) {
  if (!collection) {
    return [];
  }
  const byId = new Map(revisions.map((song) => [song.revisionId, song]));
  return collection.entries.flatMap((entry) => {
    const song = byId.get(entry.revisionId);
    return song ? [{ song, id: entry.id, key: entry.key, snippet: song.writer }] : [];
  });
}

export function addToCollection(
  collection: Collection,
  song: Pick<Song, 'revisionId' | 'key'>,
): Collection {
  const entry = { id: crypto.randomUUID(), revisionId: song.revisionId, key: song.key };
  return { ...collection, entries: [...collection.entries, entry] };
}

export function selectedCollection(collections: Collection[], id?: string) {
  return id === undefined ? collections[0] : collections.find((item) => item.id === id);
}

// A stale link must never open a different rehearsal or chart.
export function collectionSelection(options: {
  view: SongsView;
  snapshot: Pick<SongsSnapshot, 'collections' | 'charts'>;
}) {
  const { view, snapshot } = options;
  const collection = selectedCollection(snapshot.collections, view.collection);
  const items = collectionSongs(collection, snapshot.charts);
  const selected = items.find((item) => item.id === view.song);
  const unavailable =
    (view.collection !== undefined && !collection) ||
    (view.song !== undefined && !selected) ||
    (collection !== undefined && collection.entries.length !== items.length);
  const active = unavailable ? undefined : (selected ?? items[0]);
  return { collection, items, selected, active, unavailable, count: items.length };
}

type SearchRow = SongSummary & { chart: string };

export function libraryMatches(rows: SearchRow[], search = ''): LibraryMatch[] {
  return findSongs(rows, search.trim()).map(({ song: { chart: _chart, ...song }, snippet }) => ({
    song,
    snippet,
    id: song.id,
    key: song.key,
  }));
}

export function pickerPage(rows: SearchRow[], query: { search: string; page: number }): PickerPage {
  const matches = libraryMatches(rows, query.search);
  const start = query.page * pageSize;
  return {
    items: matches.slice(start, start + pageSize),
    hasNext: start + pageSize < matches.length,
    empty: !rows.length,
  };
}

export function editorTarget(options: {
  section: SongsSection;
  view: SongsView;
  canEdit: boolean;
  selected?: Song;
}): { song?: Song } | undefined {
  const { section, view, canEdit, selected } = options;
  if (!view.editor || section !== 'library' || !canEdit) {
    return undefined;
  }
  if (view.editor === 'new') {
    return { song: undefined };
  }
  if (!selected || selected.archived || selected.id !== view.song) {
    return undefined;
  }
  return { song: selected };
}

export const initialFilters: LibraryFilters = { tab: 'all_songs', descending: false, page: 0 };

/**
 * Groups matching arrangements under one song and keeps a linked arrangement on its page.
 * @param options - Search results, filters, favorites and the chart to keep active on return.
 * @returns One row per song, its matching arrangements, selection and pagination bounds.
 */
export function libraryPage(options: {
  items: LibraryMatch[];
  song?: string;
  filters: LibraryFilters;
  favorites: Set<string>;
  previewId?: string;
}): LibraryPage {
  const { items: results, favorites } = options;
  const selected = results.find((item) => item.id === options.song);
  const unavailable = options.song !== undefined && !selected;
  const filters = { ...options.filters };
  // Browser history can restore a link after the member has changed the filters.
  const linked = selected?.song;
  if (linked && filters.key !== linked.key) {
    filters.key = undefined;
  }
  if (linked && filters.tab === 'favorites' && !favorites.has(linked.songId)) {
    filters.tab = 'all_songs';
  }
  const rows: typeof results = [];
  const arrangements = new Map<string, SongSummary[]>();
  const matches = results.filter(
    ({ song }) =>
      (!filters.key || song.key === filters.key) &&
      (filters.tab !== 'favorites' || favorites.has(song.songId)),
  );
  if (filters.tab === 'recent') {
    matches.sort((a, b) => b.song.publishedAt.localeCompare(a.song.publishedAt));
  }
  const active = selected ?? matches.find((item) => item.id === options.previewId);
  for (const item of matches) {
    const { songId } = item.song;
    const siblings = arrangements.get(songId);
    if (siblings) {
      siblings.push(item.song);
    } else {
      arrangements.set(songId, [item.song]);
      rows.push(active?.song.songId === songId ? active : item);
    }
  }
  if (filters.descending) {
    rows.reverse();
  }
  const index = active ? rows.indexOf(active) : -1;
  const lastPage = Math.max(0, Math.ceil(rows.length / pageSize) - 1);
  const page = index === -1 ? Math.min(lastPage, filters.page) : Math.floor(index / pageSize);
  const start = page * pageSize;
  const items = rows.slice(start, start + pageSize);
  return {
    filters: { ...filters, page },
    items,
    arrangements: Object.fromEntries(
      items.map(({ song }) => [song.songId, arrangements.get(song.songId) ?? []]),
    ),
    selected,
    unavailable,
    active: unavailable ? undefined : (active ?? items[0]),
    count: rows.length,
    start,
    page,
    lastPage,
  };
}

/**
 * Finds collection appearances across all arrangements, including superseded revisions.
 * @param snapshot - Visible collections and pins for the active song.
 * @returns Each matching collection and entry in rehearsal order.
 */
export function songAppearances(snapshot: Pick<SongsSnapshot, 'pinnedIds' | 'collections'>) {
  const revisions = new Set(snapshot.pinnedIds);
  return snapshot.collections.flatMap((collection) =>
    collection.entries
      .filter((entry) => revisions.has(entry.revisionId))
      .map((entry) => ({ collection, entry })),
  );
}

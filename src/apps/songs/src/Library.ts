import { findSongs } from './Chart';
import type { Collection, Setlist, Song, SongsSection, SongsView } from './contracts';

export function setSongs(set: Setlist | undefined, revisions: Song[]) {
  if (!set) {
    return [];
  }
  const byId = new Map(revisions.map((song) => [song.revisionId, song]));
  return set.entries.flatMap((entry) => {
    const song = byId.get(entry.revisionId);
    return song ? [{ song, id: entry.id, key: entry.key, snippet: song.writer }] : [];
  });
}

export function addToSet(set: Setlist, song: Song): Setlist {
  const entry = { id: crypto.randomUUID(), revisionId: song.revisionId, key: song.key };
  return { ...set, entries: [...set.entries, entry] };
}

/**
 * Resolves explicit links without substituting another chart if a target is missing.
 * @param options Current section, requested view and authorized records.
 * @returns Visible results and the selected arrangement or set entry.
 */
export function selection(options: {
  section: SongsSection;
  view: SongsView;
  collection: Collection;
}) {
  const { section, view, collection } = options;
  const { sets, history, drafts, library } = collection;
  const setlists = section === 'setlists';
  const requestedSet = view.set === undefined ? sets[0] : sets.find((item) => item.id === view.set);
  const set = setlists ? requestedSet : undefined;
  const archived = section === 'library' && Boolean(view.archived);
  const query = setlists ? '' : (view.search?.trim() ?? '');
  const songs =
    section === 'drafts' ? drafts : library.filter((item) => item.archived === archived);
  const items = setlists
    ? setSongs(set, [...library, ...history])
    : findSongs(songs, query).map(({ song, snippet }) => ({
        song,
        snippet,
        id: song.id,
        key: song.key,
      }));
  const selected = items.find((item) => item.id === view.song);
  const unavailable =
    (setlists && view.set !== undefined && !set) ||
    (view.song !== undefined && !selected) ||
    (set !== undefined && set.entries.length !== items.length);
  const active = unavailable ? undefined : (selected ?? items[0]);

  const count = setlists ? items.length : new Set(items.map((item) => item.song.songId)).size;
  return { set, items, selected, active, query, unavailable, archived, count };
}

export function editorTarget(options: {
  section: SongsSection;
  view: SongsView;
  canEdit: boolean;
  selected?: Song;
}): { song?: Song } | undefined {
  const { section, view, canEdit, selected } = options;
  if (!view.editor || section === 'setlists' || (section === 'library' && !canEdit)) {
    return undefined;
  }
  if (view.editor === 'new') {
    return section === 'library' ? { song: undefined } : undefined;
  }
  if (!selected || selected.archived || selected.id !== view.song) {
    return undefined;
  }
  return { song: selected };
}

export type LibraryFilters = {
  tab: 'all_songs' | 'favorites' | 'recent';
  key?: Song['key'];
  descending: boolean;
  page: number;
};

export const initialFilters: LibraryFilters = { tab: 'all_songs', descending: false, page: 0 };
const pageSize = 18;

/**
 * Groups matching arrangements under one song and keeps a linked arrangement on its page.
 * @param options Search results, filters, favorites and the chart to keep active on return.
 * @returns One row per song, its matching arrangements, selection and pagination bounds.
 */
export function libraryPage(options: {
  result: ReturnType<typeof selection>;
  filters: LibraryFilters;
  favorites: Set<string>;
  previewId?: string;
}) {
  const { result, favorites } = options;
  const filters = { ...options.filters };
  // Browser history can restore a link after the member has changed the filters.
  const linked = result.selected?.song;
  if (linked && filters.key !== linked.key) {
    filters.key = undefined;
  }
  if (linked && filters.tab === 'favorites' && !favorites.has(linked.songId)) {
    filters.tab = 'all_songs';
  }
  const rows: typeof result.items = [];
  const arrangements = new Map<string, Song[]>();
  const matches = result.items.filter(
    ({ song }) =>
      (!filters.key || song.key === filters.key) &&
      (filters.tab !== 'favorites' || favorites.has(song.songId)),
  );
  if (filters.tab === 'recent') {
    matches.sort((a, b) => b.song.publishedAt.localeCompare(a.song.publishedAt));
  }
  const active = result.selected ?? matches.find((item) => item.id === options.previewId);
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
    filters,
    items,
    arrangements,
    selected: result.selected,
    active: result.unavailable ? undefined : (active ?? items[0]),
    count: rows.length,
    start,
    page,
    lastPage,
  };
}

/**
 * Finds setlist appearances across all arrangements, including superseded revisions.
 * @param songId Shared song ID.
 * @param collection Published songs, history and setlists available to the member.
 * @returns Each matching set and entry in rehearsal order.
 */
export function songAppearances(
  songId: string,
  collection: Pick<Collection, 'library' | 'history' | 'sets'>,
) {
  const revisions = new Set(
    [...collection.library, ...collection.history]
      .filter((song) => song.songId === songId)
      .map((song) => song.revisionId),
  );
  return collection.sets.flatMap((set) =>
    set.entries.filter((entry) => revisions.has(entry.revisionId)).map((entry) => ({ set, entry })),
  );
}

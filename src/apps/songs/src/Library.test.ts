import { describe, expect, it } from 'vitest';
import type { Collection, Song, SongsSnapshot } from './contracts';
import {
  addToCollection,
  collectionSongs,
  editorTarget,
  initialFilters,
  libraryPage,
  collectionSelection,
  libraryMatches,
  pageSize,
  pickerPage,
  songAppearances,
} from './Library';

const song: Song = {
  id: 'arrangement',
  songId: 'song',
  revisionId: 'first',
  title: 'Dawn',
  writer: 'Sam',
  chart: '[G]Hello',
  arrangement: 'Acoustic',
  key: 'G',
  tempo: 90,
  revision: 1,
  version: 1,
  archived: false,
  publishedAt: '2026-01-01T12:00:00Z',
  publishedBy: 'Sam',
  artist: '',
  language: '',
  credits: '',
  source: '',
  meter: '4/4',
};
const friday: Collection = {
  id: 'friday',
  title: 'Friday',
  isPublic: false,
  isLocked: false,
  isOwner: true,
  canClaim: false,
  entries: [],
  version: 1,
};
const snapshot: SongsSnapshot = {
  collections: [addToCollection(friday, song)],
  charts: [song],
  pinnedIds: [song.revisionId],
  arrangements: [],
  preferences: { chords: true, large: false, capos: {} },
};

describe(editorTarget, () => {
  const options = {
    section: 'library',
    view: { editor: 'song', song: song.id },
    selected: song,
    canEdit: true,
  } as const;

  it('opens the requested arrangement for a library editor', () => {
    expect(editorTarget(options)?.song).toBe(song);
  });

  it('keeps unavailable, archived and read-only charts out of the editor', () => {
    expect(editorTarget({ ...options, selected: undefined })).toBeUndefined();
    expect(editorTarget({ ...options, selected: { ...song, id: 'other' } })).toBeUndefined();
    expect(editorTarget({ ...options, selected: { ...song, archived: true } })).toBeUndefined();
    expect(editorTarget({ ...options, canEdit: false })).toBeUndefined();
    expect(editorTarget({ ...options, section: 'collections' })).toBeUndefined();
  });

  it('prevents readers from creating songs', () => {
    expect(editorTarget({ ...options, view: { editor: 'new' }, canEdit: false })).toBeUndefined();
  });
});

describe(addToCollection, () => {
  it('gives each repeat its own performance key', () => {
    const collection = addToCollection(addToCollection(friday, song), song);
    const [first, second] = collection.entries;

    expect(first?.id).not.toBe(second?.id);

    if (first) {
      first.key = 'A';
    }

    expect(collectionSongs(collection, [song]).map((entry) => entry.key)).toStrictEqual(['A', 'G']);
    expect(song.key).toBe('G');
    expect(friday.entries).toHaveLength(0);
  });
});

describe(collectionSelection, () => {
  it('keeps the rehearsed revision after publication and archive', () => {
    const result = collectionSelection({ snapshot, view: { collection: 'friday' } });

    expect(result.active?.song).toStrictEqual(song);
    expect(result.unavailable).toBeFalsy();
  });

  it.each([
    { collection: 'missing' },
    { collection: '' },
    { collection: 'friday', song: '' },
    { collection: 'friday', song: 'missing' },
  ])('rejects a stale link to %o', (view) => {
    const result = collectionSelection({ snapshot, view });

    expect(result.unavailable).toBeTruthy();
    expect(result.active).toBeUndefined();
  });

  it('counts distinct songs in the library and every appearance in a collection', () => {
    const choir = { ...song, id: 'choir', arrangement: 'Choir', revisionId: 'choir-first' };
    const collection = addToCollection(addToCollection(friday, song), song);
    const page = libraryPage({
      items: libraryMatches([song, choir]),
      favorites: new Set(),
      filters: initialFilters,
    });

    expect(page.count).toBe(1);
    expect(
      collectionSelection({ snapshot: { ...snapshot, collections: [collection] }, view: {} }).count,
    ).toBe(2);
  });

  it('keeps an empty collection view separate from the library', () => {
    const result = collectionSelection({
      snapshot: { ...snapshot, collections: [] },
      view: {},
    });

    expect(result.items).toHaveLength(0);
    expect(result.unavailable).toBeFalsy();
  });
});

describe(pickerPage, () => {
  it('paginates matching arrangements independently without sending their source charts', () => {
    const rows = Array.from({ length: pageSize + 1 }, (_, index) => ({
      ...song,
      id: String(index),
      arrangement: `Part ${index}`,
      chart: '{custom: private notes}\n[G]Lu[D]mière',
    }));
    const source = [song, ...rows];
    const first = pickerPage(source, { search: 'lumiere', page: 0 });
    const last = pickerPage(source, { search: 'lumiere', page: 1 });

    expect(first.hasNext).toBeTruthy();
    expect(first.items).toHaveLength(pageSize);
    expect(last.hasNext).toBeFalsy();
    expect(last.items).toHaveLength(1);

    const items = [...first.items, ...last.items];

    expect(items.map((item) => item.id)).toStrictEqual(rows.map((row) => row.id));

    for (const item of items) {
      expect(item.snippet).toBe('Lumière');
      expect(item.song).not.toHaveProperty('chart');
    }
  });

  it('distinguishes an empty library from a search with no matching arrangements', () => {
    const query = { search: 'night', page: 0 };

    expect(pickerPage([], query)).toStrictEqual({ items: [], hasNext: false, empty: true });
    expect(pickerPage([song], query)).toStrictEqual({ items: [], hasNext: false, empty: false });
  });
});

describe(libraryPage, () => {
  const choir: Song = {
    ...song,
    id: 'choir',
    key: 'D',
    arrangement: 'Choir',
    revisionId: 'other',
    chart: '[D]Rise',
    publishedAt: '2026-03-01T10:00:00Z',
  };
  const dusk: Song = {
    ...song,
    id: 'dusk',
    songId: 'dusk',
    title: 'Dusk',
    publishedAt: '2026-02-01T10:00:00Z',
  };
  const rows = [song, dusk, choir];
  const items = libraryMatches(rows);
  const favorites = new Set([song.songId]);

  it('displays the linked arrangement once for a song with multiple charts', () => {
    const page = libraryPage({ items, song: choir.id, filters: initialFilters, favorites });

    expect(page.items.map(({ id }) => id)).toStrictEqual([choir.id, dusk.id]);
    expect(page.active?.song.id).toBe(choir.id);
    expect(page.arrangements[song.songId]?.map((row) => row.id)).toStrictEqual([song.id, choir.id]);
    expect(page.arrangements[dusk.songId]?.map((row) => row.id)).toStrictEqual([dusk.id]);
  });

  it('keeps only matching charts under a lyric search result', () => {
    const page = libraryPage({
      items: libraryMatches(rows, 'rise'),
      filters: initialFilters,
      favorites,
    });

    expect(page.arrangements[song.songId]?.map((row) => row.id)).toStrictEqual([choir.id]);
  });

  it('keeps the previous arrangement active when returning to the list', () => {
    const page = libraryPage({ items, filters: initialFilters, favorites, previewId: choir.id });

    expect(page.selected).toBeUndefined();
    expect(page.active?.song.id).toBe(choir.id);
    expect(page.items.map(({ id }) => id)).toStrictEqual([choir.id, dusk.id]);
  });

  it('filters by key and favorite song before grouping arrangements', () => {
    const filters = { ...initialFilters, tab: 'favorites', key: 'D' } as const;
    const page = libraryPage({ items, filters, favorites });

    expect(page.count).toBe(1);
    expect(page.active?.song.id).toBe(choir.id);
    expect(page.arrangements[song.songId]?.map((row) => row.id)).toStrictEqual([choir.id]);
  });

  it('keeps a restored link visible when filters exclude its song', () => {
    const filters = { ...initialFilters, tab: 'favorites', key: 'D' } as const;
    const page = libraryPage({ items, song: dusk.id, filters, favorites });

    expect(page.active?.song.id).toBe(dusk.id);
    expect(page.items).toContain(page.selected);
    expect(page.filters.tab).toBe('all_songs');
    expect(page.filters.key).toBeUndefined();
  });

  it('orders recent songs by the latest matching arrangement', () => {
    const filters = { ...initialFilters, tab: 'recent' } as const;
    const page = libraryPage({ items, filters, favorites });

    expect(page.items.map(({ id }) => id)).toStrictEqual([choir.id, dusk.id]);
    expect(page.arrangements[song.songId]?.map((row) => row.id)).toStrictEqual([choir.id, song.id]);
    expect(
      libraryPage({ items, favorites, filters: { ...filters, descending: true } }).active?.song.id,
    ).toBe(dusk.id);
  });

  it('opens the page containing a linked song and clamps empty trailing pages', () => {
    const library = Array.from({ length: 19 }, (_, index) => ({
      ...song,
      id: String(index),
      songId: String(index),
    }));
    const page = libraryPage({
      items: libraryMatches(library),
      song: '18',
      filters: initialFilters,
      favorites,
    });

    expect(Object.keys(page.arrangements)).toStrictEqual(['18']);
    expect(page).toMatchObject({
      start: 18,
      count: 19,
      page: 1,
      filters: { page: 1 },
      active: { id: '18' },
    });

    const filters = { ...initialFilters, page: 1, descending: true };

    expect(libraryPage({ items: libraryMatches(library), filters, favorites })).toMatchObject({
      page: 1,
      active: { id: '0' },
    });

    const search = libraryMatches(rows, 'rise');

    expect(
      libraryPage({ items: search, filters: { ...initialFilters, page: 1 }, favorites }),
    ).toMatchObject({
      start: 0,
      count: 1,
      page: 0,
      active: { id: choir.id },
    });
  });
});

describe(songAppearances, () => {
  it('preserves performance keys for repeated entries from earlier revisions', () => {
    const first = { id: 'first', revisionId: song.revisionId, key: 'G' } as const;
    const second = { ...first, id: 'second', key: 'A' } as const;
    const collection = { ...friday, entries: [first, second] };

    expect(songAppearances({ ...snapshot, collections: [collection] })).toStrictEqual([
      { collection, entry: first },
      { collection, entry: second },
    ]);
  });
});

import { describe, expect, it } from 'vitest';
import type { Collection, Song, SongsSnapshot } from './contracts';
import {
  addToCollection,
  collectionSongs,
  editorTarget,
  initialFilters,
  libraryPage,
  selection,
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
  isOwner: true,
  canClaim: false,
  entries: [],
  version: 1,
};
const snapshot: SongsSnapshot = {
  collections: [addToCollection(friday, song)],
  library: [{ ...song, title: 'Daybreak', revision: 2, revisionId: 'second', archived: true }],
  history: [song],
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

describe(selection, () => {
  it('keeps the rehearsed revision after publication and archive', () => {
    const result = selection({ snapshot, section: 'collections', view: { collection: 'friday' } });
    expect(result.active?.song).toStrictEqual(song);
    expect(result.unavailable).toBeFalsy();
  });

  it('excludes archived arrangements and older revisions from normal searches', () => {
    const options = { snapshot, section: 'library' } as const;
    expect(selection({ ...options, view: { search: 'hello' } }).items).toHaveLength(0);
    expect(selection({ ...options, view: { archived: true } }).active?.song.title).toBe('Daybreak');
    expect(selection({ ...options, view: { archived: true, search: 'Dawn' } }).items).toHaveLength(
      0,
    );
  });

  it.each([
    { collection: 'missing' },
    { collection: '' },
    { collection: 'friday', song: '' },
    { collection: 'friday', song: 'missing' },
  ])('rejects a stale link to %o', (view) => {
    const result = selection({ snapshot, section: 'collections', view });
    expect(result.unavailable).toBeTruthy();
    expect(result.active).toBeUndefined();
  });

  it('counts distinct songs in the library and every appearance in a collection', () => {
    const choir = { ...song, id: 'choir', arrangement: 'Choir', revisionId: 'choir-first' };
    const collection = addToCollection(addToCollection(friday, song), song);
    const library = { ...snapshot, library: [song, choir], collections: [collection] };
    const result = selection({ snapshot: library, section: 'library', view: {} });
    expect(result.items).toHaveLength(2);
    expect(result.count).toBe(1);
    expect(selection({ snapshot: library, section: 'collections', view: {} }).count).toBe(2);
  });

  it('keeps an empty collection view separate from the library', () => {
    const result = selection({
      snapshot: { ...snapshot, collections: [], library: [song] },
      section: 'collections',
      view: {},
    });
    expect(result.items).toHaveLength(0);
    expect(result.unavailable).toBeFalsy();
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
  const options = {
    section: 'library' as const,
    snapshot: { ...snapshot, library: [song, dusk, choir] },
  };
  const favorites = new Set([song.songId]);

  it('displays the linked arrangement once for a song with multiple charts', () => {
    const result = selection({ ...options, view: { song: choir.id } });
    const page = libraryPage({ result, filters: initialFilters, favorites });
    expect(page.items.map(({ id }) => id)).toStrictEqual([choir.id, dusk.id]);
    expect(page.active?.song).toBe(choir);
    expect(page.arrangements.get(song.songId)).toStrictEqual([song, choir]);
    expect(page.arrangements.get(dusk.songId)).toStrictEqual([dusk]);
  });

  it('keeps only matching charts under a lyric search result', () => {
    const result = selection({ ...options, view: { search: 'rise' } });
    const page = libraryPage({ result, filters: initialFilters, favorites });
    expect(page.arrangements.get(song.songId)).toStrictEqual([choir]);
  });

  it('keeps the previous arrangement active when returning to the list', () => {
    const result = selection({ ...options, view: {} });
    const page = libraryPage({ result, filters: initialFilters, favorites, previewId: choir.id });
    expect(page.selected).toBeUndefined();
    expect(page.active?.song).toBe(choir);
    expect(page.items.map(({ id }) => id)).toStrictEqual([choir.id, dusk.id]);
  });

  it('filters by key and favorite song before grouping arrangements', () => {
    const result = selection({ ...options, view: {} });
    const filters = { ...initialFilters, tab: 'favorites', key: 'D' } as const;
    const page = libraryPage({ result, filters, favorites });
    expect(page.count).toBe(1);
    expect(page.active?.song).toBe(choir);
    expect(page.arrangements.get(song.songId)).toStrictEqual([choir]);
  });

  it('keeps a restored link visible when filters exclude its song', () => {
    const result = selection({ ...options, view: { song: dusk.id } });
    const filters = { ...initialFilters, tab: 'favorites', key: 'D' } as const;
    const page = libraryPage({ result, filters, favorites });
    expect(page.active?.song).toBe(dusk);
    expect(page.items).toContain(result.selected);
    expect(page.filters.tab).toBe('all_songs');
    expect(page.filters.key).toBeUndefined();
  });

  it('orders recent songs by the latest matching arrangement', () => {
    const result = selection({ ...options, view: {} });
    const filters = { ...initialFilters, tab: 'recent' } as const;
    const page = libraryPage({ result, filters, favorites });
    expect(page.items.map(({ id }) => id)).toStrictEqual([choir.id, dusk.id]);
    expect(page.arrangements.get(song.songId)).toStrictEqual([choir, song]);
    expect(
      libraryPage({ result, favorites, filters: { ...filters, descending: true } }).active?.song,
    ).toBe(dusk);
  });

  it('opens the page containing a linked song and clamps empty trailing pages', () => {
    const library = Array.from({ length: 19 }, (_, index) => ({
      ...song,
      id: String(index),
      songId: String(index),
    }));
    const result = selection({
      section: 'library',
      snapshot: { ...snapshot, library },
      view: { song: '18' },
    });
    expect(libraryPage({ result, filters: initialFilters, favorites })).toMatchObject({
      start: 18,
      count: 19,
      page: 1,
      filters: { page: 1 },
      active: { id: '18' },
    });
    const restored = selection({ ...options, snapshot: { ...snapshot, library }, view: {} });
    const filters = { ...initialFilters, page: 1, descending: true };
    expect(libraryPage({ result: restored, filters, favorites })).toMatchObject({
      page: 1,
      active: { id: '0' },
    });
    const search = selection({ ...options, view: { search: 'rise' } });
    expect(
      libraryPage({ result: search, filters: { ...initialFilters, page: 1 }, favorites }),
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
    expect(songAppearances(song.songId, { ...snapshot, collections: [collection] })).toStrictEqual([
      { collection, entry: first },
      { collection, entry: second },
    ]);
  });
});

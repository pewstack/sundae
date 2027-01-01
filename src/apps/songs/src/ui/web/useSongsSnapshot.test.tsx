import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from 'vitest-browser-react';
import type {
  Collection,
  SongsActions,
  SongsQuery,
  SongsResult,
  SongsSnapshot,
} from '../../contracts';
import { initialFilters, libraryMatches, libraryPage } from '../../Library';
import { defaultPreferences } from '../../Preferences';
import { useSongsSnapshot } from './useSongsSnapshot';

const friday: Collection = {
  id: 'friday',
  title: 'Friday',
  version: 1,
  isPublic: true,
  isLocked: false,
  isOwner: false,
  canClaim: false,
  entries: [],
};
const sunday = { ...friday, id: 'sunday', title: 'Sunday', isOwner: true };
const snapshot: SongsSnapshot = {
  charts: [],
  arrangements: [],
  pinnedIds: [],
  collections: [friday, sunday],
  preferences: defaultPreferences,
};
const loaded = {
  status: 'ok',
  snapshot,
  grants: { canEditLibrary: true, sharedCollections: 'write' },
} as const;
const library = {
  section: 'library',
  filters: initialFilters,
  search: 'unreleased lyric',
} as const;
const favoritesQuery = {
  section: 'library',
  filters: { ...initialFilters, tab: 'favorites' },
} as const;

function favoriteSongs(favorites: string[]) {
  const items = libraryMatches(
    ['dawn', 'dusk'].map((id) => ({
      id,
      songId: id,
      revisionId: id,
      revision: 1,
      publishedAt: '2026-01-01',
      title: id,
      writer: '',
      artist: '',
      arrangement: 'Acoustic',
      key: 'G',
      tempo: 90,
      chart: '',
    })),
  );
  const page = libraryPage({
    items,
    filters: favoritesQuery.filters,
    favorites: new Set(favorites),
  });
  const preferences = { ...defaultPreferences, favorites };
  return { ...loaded, snapshot: { ...snapshot, page, preferences } };
}

function setup() {
  const actions = {
    read: vi.fn<SongsActions['read']>().mockResolvedValue(loaded),
    change: vi.fn<SongsActions['change']>(),
    verify: vi.fn<SongsActions['verify']>(),
    verifyChart: vi.fn<SongsActions['verifyChart']>(),
    lookup: vi.fn<SongsActions['lookup']>(),
  };
  async function open() {
    const hook = await renderHook((collection: string = friday.id) =>
      useSongsSnapshot(actions, { section: 'collections', collection }),
    );
    await hook.act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    return hook;
  }
  async function searchLibrary() {
    const hook = await renderHook(() => useSongsSnapshot(actions, library));
    await hook.act(async () => {
      await vi.advanceTimersByTimeAsync(150);
    });
    return hook;
  }
  return { actions, open, searchLibrary };
}

async function overlapFavoriteRemovals() {
  const { actions } = setup();
  const refresh = Promise.withResolvers<SongsResult>();
  const second = Promise.withResolvers<Awaited<ReturnType<SongsActions['change']>>>();
  actions.read
    .mockResolvedValueOnce(favoriteSongs(['dawn', 'dusk']))
    .mockReturnValueOnce(refresh.promise);
  actions.change
    .mockResolvedValueOnce({
      status: 'preferences',
      preferences: { ...defaultPreferences, favorites: ['dusk'] },
      grants: { canEditLibrary: true, sharedCollections: 'write' },
    })
    .mockReturnValueOnce(second.promise);
  const { result, act, rerender } = await renderHook((query: SongsQuery = favoritesQuery) =>
    useSongsSnapshot(actions, query),
  );
  async function runTimers() {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
  }
  await runTimers();
  await act(async () => {
    await result.current.savePreferences({ setting: 'favorite', songId: 'dawn', value: false });
  });
  await runTimers();

  expect(actions.read).toHaveBeenCalledTimes(2);

  await act(() => {
    void result.current.savePreferences({ setting: 'favorite', songId: 'dusk', value: false });
  });
  await act(async () => {
    refresh.resolve(favoriteSongs(['dusk']));
    await vi.advanceTimersByTimeAsync(0);
  });

  expect(actions.read).toHaveBeenCalledTimes(2);

  return { actions, result, act, rerender, second, runTimers };
}

describe(useSongsSnapshot, () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    { outcome: 'succeeds', favorites: [] },
    { outcome: 'fails', favorites: ['dusk'] },
  ])('refreshes favorites when an overlapping removal $outcome', async ({ outcome, favorites }) => {
    const { actions, result, act, second, runTimers } = await overlapFavoriteRemovals();
    actions.read.mockResolvedValue(favoriteSongs(favorites));
    await act(async () => {
      second.resolve(
        outcome === 'fails'
          ? { status: 'failed' }
          : {
              status: 'preferences',
              preferences: { ...defaultPreferences, favorites },
              grants: { canEditLibrary: true, sharedCollections: 'write' },
            },
      );
      await second.promise;
    });
    await runTimers();

    expect(result.current.preferences?.favorites).toStrictEqual(favorites);

    const page = result.current.data?.snapshot.page;

    expect(page?.items.map(({ song }) => song.songId)).toStrictEqual(favorites);
    expect(page?.count).toBe(favorites.length);
    expect(actions.read).toHaveBeenCalledTimes(3);
  });

  it('loads another view without waiting for or restarting after a favorite removal', async () => {
    const { actions, result, act, rerender, second, runTimers } = await overlapFavoriteRemovals();
    const navigation = Promise.withResolvers<SongsResult>();
    actions.read.mockReturnValueOnce(navigation.promise);
    const query = { section: 'collections', collection: friday.id } as const;
    await rerender(query);
    await runTimers();

    expect(actions.read).toHaveBeenLastCalledWith(query);

    await act(async () => {
      second.resolve({ status: 'failed' });
      await second.promise;
    });
    await runTimers();
    await act(async () => {
      navigation.resolve(loaded);
      await navigation.promise;
    });

    expect(result.current.data?.snapshot).toStrictEqual(snapshot);
    expect(actions.read).toHaveBeenCalledTimes(3);
  });

  it('keeps private lyrics out of preference saves without reloading the library', async () => {
    const { actions, searchLibrary } = setup();
    const { result, act } = await searchLibrary();
    const edit = { setting: 'large', value: true } as const;
    const preferences = { ...defaultPreferences, large: true };
    actions.change.mockResolvedValue({
      status: 'preferences',
      preferences,
      grants: { canEditLibrary: true, sharedCollections: 'write' },
    });

    await act(async () => {
      await result.current.savePreferences(edit);
    });

    expect(actions.change).toHaveBeenCalledExactlyOnceWith({ type: 'preferences', edit }, null);
    expect(actions.read).toHaveBeenCalledExactlyOnceWith(library);
    expect(result.current.preferences).toStrictEqual(preferences);
    expect(result.current.loading).toBeFalsy();
  });

  it('reloads only the filtered library after archiving a search result', async () => {
    const { actions, searchLibrary } = setup();
    const { result, act } = await searchLibrary();
    const change = { type: 'archive', songId: 'dawn', version: 1, archived: true } as const;
    actions.change.mockResolvedValue({ status: 'saved' });
    const page = libraryPage({ filters: initialFilters, items: [], favorites: new Set() });
    actions.read.mockResolvedValueOnce({ ...loaded, snapshot: { ...snapshot, page } });

    await act(async () => {
      await expect(result.current.save(change)).resolves.toBeTruthy();
    });

    expect(actions.change).toHaveBeenCalledExactlyOnceWith(change, null);
    expect(result.current.loading).toBeTruthy();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(150);
    });

    expect(actions.read.mock.calls).toStrictEqual([[library], [library]]);
    expect(result.current.data?.snapshot.page).toStrictEqual(page);
    expect(result.current.loading).toBeFalsy();
  });

  it('keeps a collection save successful when reloading the search fails', async () => {
    const { actions, searchLibrary } = setup();
    const { result, act } = await searchLibrary();
    const change = { type: 'collection', collection: sunday } as const;
    actions.change.mockResolvedValue({ status: 'saved' });
    actions.read.mockRejectedValueOnce(new Error('Offline'));

    await act(async () => {
      await expect(result.current.save(change)).resolves.toBeTruthy();
    });

    expect(actions.change).toHaveBeenCalledExactlyOnceWith(change, null);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(150);
    });

    expect(actions.read.mock.calls).toStrictEqual([[library], [library]]);
    expect(result.current.error).toBe('failed');
    expect(result.current.data).toBeUndefined();
  });

  it('ignores a late rehearsal response after the musician switches collections', async () => {
    const { actions, open } = setup();
    const first = Promise.withResolvers<SongsResult>();
    actions.read.mockReturnValueOnce(first.promise);
    const { result, rerender, act } = await open();

    expect(actions.read).toHaveBeenCalledWith({
      section: 'collections',
      collection: friday.id,
    });

    await rerender(sunday.id);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(result.current.loading).toBeFalsy();
    expect(actions.read).toHaveBeenLastCalledWith({
      section: 'collections',
      collection: sunday.id,
    });

    await act(async () => {
      first.resolve({ status: 'failed' });
      await first.promise;
    });

    expect(result.current.error).toBeUndefined();
    expect(result.current.data?.snapshot).toStrictEqual(snapshot);
  });

  it('rolls back only the failed personal setting while another save is pending', async () => {
    const { actions, open } = setup();
    const first = Promise.withResolvers<SongsResult>();
    const second = Promise.withResolvers<Awaited<ReturnType<SongsActions['change']>>>();
    actions.change.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const { result, act } = await open();
    let chords: Promise<void>;
    let capo: Promise<void>;
    await act(() => {
      chords = result.current.savePreferences({
        setting: 'chords',
        value: false,
      });
      capo = result.current.savePreferences({
        setting: 'capo',
        id: 'repeat',
        value: 3,
      });
    });

    expect(result.current.preferences).toStrictEqual({
      chords: false,
      large: false,
      capos: { repeat: 3 },
    });

    await act(async () => {
      first.reject(new Error('Offline'));
      await chords;
    });
    const preferences = { ...defaultPreferences, capos: { repeat: 3 } };

    expect(result.current.error).toBe('failed');
    expect(result.current).toMatchObject({
      preferences,
      data: { snapshot: { preferences: defaultPreferences } },
    });

    await act(async () => {
      second.resolve({
        status: 'preferences',
        preferences,
        grants: { canEditLibrary: false, sharedCollections: 'read' },
      });
      await capo;
    });

    expect(result.current.data).toMatchObject({
      grants: { canEditLibrary: false, sharedCollections: 'read' },
      snapshot: { ...snapshot, preferences },
    });
    expect(actions.read).toHaveBeenCalledOnce();
  });

  it('accepts a pending refresh when verification confirms the same access', async () => {
    const { actions, open } = setup();
    const { result, act } = await open();
    const refresh = Promise.withResolvers<SongsResult>();
    actions.read.mockReturnValueOnce(refresh.promise);
    actions.verify.mockResolvedValue({
      grants: { ...loaded.grants },
      publicCollectionIds: [friday.id, sunday.id],
    });
    const updated = { ...friday, version: 2 };

    await act(async () => {
      result.current.refresh();
      await result.current.verify();
      refresh.resolve({ ...loaded, snapshot: { ...snapshot, collections: [updated, sunday] } });
      await refresh.promise;
    });

    expect(result.current.data?.snapshot.collections).toStrictEqual([updated, sunday]);
  });

  it.each([
    {
      change: 'shared access is revoked',
      grants: { canEditLibrary: true, sharedCollections: 'none' } as const,
      collections: [],
    },
    {
      change: 'rehearsals become private',
      grants: loaded.grants,
      collections: [{ ...sunday, isPublic: false }],
    },
  ])('discards an older refresh when $change', async ({ grants, collections }) => {
    const { actions, open } = setup();
    actions.verify.mockResolvedValue({ grants, publicCollectionIds: [] });
    const { result, act } = await open();
    const refresh = Promise.withResolvers<SongsResult>();
    actions.read.mockReturnValueOnce(refresh.promise);

    await act(async () => {
      result.current.refresh();

      await expect(result.current.verify(sunday.id)).resolves.toBeFalsy();

      refresh.resolve(loaded);
      await refresh.promise;
    });

    expect(result.current.data?.grants).toStrictEqual(grants);
    expect(result.current.data?.snapshot.collections).toStrictEqual(collections);
    expect(actions.read).toHaveBeenCalledTimes(2);
  });

  it('reloads the requested collection when grants change during navigation', async () => {
    const { actions, open } = setup();
    const { result, act, rerender } = await open();
    const navigation = Promise.withResolvers<SongsResult>();
    const grants = { canEditLibrary: true, sharedCollections: 'read' } as const;
    actions.read.mockReturnValueOnce(navigation.promise).mockResolvedValue({ ...loaded, grants });
    actions.verify.mockResolvedValue({ grants, publicCollectionIds: [friday.id, sunday.id] });

    await rerender(sunday.id);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    await act(async () => {
      await result.current.verify();
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(actions.read).toHaveBeenCalledTimes(3);
    expect(actions.read).toHaveBeenLastCalledWith({
      section: 'collections',
      collection: sunday.id,
    });
    expect(result.current.loading).toBeFalsy();
    expect(result.current.data?.grants).toStrictEqual(grants);

    await act(async () => {
      navigation.resolve(loaded);
      await navigation.promise;
    });

    expect(result.current.data?.grants).toStrictEqual(grants);
  });

  it('discards an in-flight refresh when the session loses access', async () => {
    const { actions, open } = setup();
    const { result, act } = await open();

    expect(result.current.loading).toBeFalsy();

    const refresh = Promise.withResolvers<SongsResult>();
    actions.read.mockReturnValueOnce(refresh.promise);
    actions.verify.mockResolvedValue(null);
    await act(async () => {
      result.current.refresh();

      await expect(result.current.verify()).resolves.toBeFalsy();
    });

    expect(actions.read).toHaveBeenCalledTimes(2);

    await act(async () => {
      refresh.resolve(loaded);
      await refresh.promise;
    });

    expect(result.current.data).toBeUndefined();
    expect(result.current.preferences).toBeUndefined();
    expect(result.current.error).toBe('unavailable');
  });
});

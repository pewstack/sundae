import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from 'vitest-browser-react';
import type { Collection, SongsActions, SongsResult, SongsSnapshot } from '../../contracts';
import { initialFilters, libraryPage } from '../../Library';
import { defaultPreferences } from '../../Preferences';
import { useSongsSnapshot } from './useSongsSnapshot';

const friday: Collection = {
  id: 'friday',
  title: 'Friday',
  version: 1,
  isPublic: true,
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
const loaded = { status: 'ok', snapshot, canEdit: true } as const;
const library = {
  section: 'library',
  filters: initialFilters,
  search: 'unreleased lyric',
} as const;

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

describe(useSongsSnapshot, () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('keeps private lyrics out of preference saves without reloading the library', async () => {
    const { actions, searchLibrary } = setup();
    const { result, act } = await searchLibrary();
    const edit = { setting: 'large', value: true } as const;
    const preferences = { ...defaultPreferences, large: true };
    actions.change.mockResolvedValue({ status: 'preferences', preferences, canEdit: true });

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
      second.resolve({ status: 'preferences', preferences, canEdit: false });
      await capo;
    });
    expect(result.current.data).toMatchObject({
      canEdit: false,
      snapshot: { ...snapshot, preferences },
    });
    expect(actions.read).toHaveBeenCalledOnce();
  });

  it('drops revoked rehearsals and keeps the owner’s private copy on a sharing check', async () => {
    const { actions, open } = setup();
    actions.verify.mockResolvedValue({ publicCollectionIds: [] });
    const { result, act } = await open();
    expect(result.current.loading).toBeFalsy();
    await act(async () => {
      await expect(result.current.verify(friday.id)).resolves.toBeFalsy();
    });
    expect(result.current.data?.snapshot.collections).toStrictEqual([
      { ...sunday, isPublic: false },
    ]);
    expect(actions.read).toHaveBeenCalledOnce();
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

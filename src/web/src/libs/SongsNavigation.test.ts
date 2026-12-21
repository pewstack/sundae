import { describe, expect, it } from 'vitest';
import { songsCollectionsSection } from './AppMenus';
import { workspacePath } from './DashboardPaths';
import { songsPath, songsView } from './SongsNavigation';

describe(songsPath, () => {
  const library = '/fr/acme/north/songs';

  it('round-trips the public library controls without including private lyrics', () => {
    const filters = { key: 'F♯', tab: 'recent', descending: true, page: 2 } as const;
    const view = { filters, archived: true, song: 'chart', search: 'unreleased verse' };
    const path = songsPath(library, view);
    expect(path).toBe(
      `${library}?song=chart&archived=1&key=F%E2%99%AF&tab=recent&order=desc&page=3`,
    );
    const restored = songsView(new URL(path, 'https://example.test').searchParams);
    expect(restored).toMatchObject({ filters, song: 'chart', archived: true });
    expect(restored.search).toBeUndefined();
  });

  it('keeps a collection entry in the registered section of the current church', () => {
    const path = workspacePath('/acme/~users', songsCollectionsSection.path);
    expect(songsPath(path, { collection: 'friday', song: 'repeat' })).toBe(
      '/acme/~users/songs/collections?song=repeat&collection=friday',
    );
  });

  it('omits default filters and keeps share links specific to their target', () => {
    const defaults = songsView(new URLSearchParams());
    expect(songsPath(library, defaults)).toBe(library);
    expect(songsPath(library, { song: 'chart', search: 'lyrics' })).toBe(`${library}?song=chart`);
  });
});

describe(songsView, () => {
  it.each(['-3', '0', '1.5', 'Infinity', '9007199254740992'])(
    'discards invalid page %s and ignores unsupported filters and search parameters',
    (page) => {
      const params = new URLSearchParams({ page, tab: 'other', key: 'H', order: 'other', q: 'a' });
      const view = songsView(params);
      expect(view.filters).toStrictEqual({
        tab: 'all_songs',
        key: undefined,
        descending: false,
        page: 0,
      });
      expect(view.search).toBeUndefined();
    },
  );

  it('distinguishes editing an arrangement from creating a song', () => {
    expect(songsView(new URLSearchParams('song=arr&edit=details'))).toMatchObject({
      editor: 'details',
      song: 'arr',
    });
    expect(songsView(new URLSearchParams('new=1&edit=song')).editor).toBe('new');
    expect(songsView(new URLSearchParams('edit=unknown')).editor).toBeUndefined();
  });
});

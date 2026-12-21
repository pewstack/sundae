import type { SongsView } from '@sundae/app-songs/contracts';
import { parseKey } from '@sundae/app-songs/contracts';

export function songsView(params: Pick<URLSearchParams, 'get'>): SongsView {
  const edit = params.get('edit');
  const editing = edit === 'song' || edit === 'details' ? edit : undefined;
  const tab = params.get('tab');
  const page = Number(params.get('page'));
  return {
    editor: params.get('new') === '1' ? 'new' : editing,
    song: params.get('song') ?? undefined,
    collection: params.get('collection') ?? undefined,
    previewId: params.get('preview') ?? undefined,
    archived: params.get('archived') === '1',
    filters: {
      key: parseKey(params.get('key') ?? ''),
      tab: tab === 'favorites' || tab === 'recent' ? tab : 'all_songs',
      descending: params.get('order') === 'desc',
      page: Number.isSafeInteger(page) && page > 0 ? page - 1 : 0,
    },
  };
}

// Allowlist public fields. The library search can contain private lyrics.
export function songsPath(path: string, view: SongsView) {
  const { filters } = view;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({
    new: view.editor === 'new' ? '1' : undefined,
    edit: view.editor === 'new' ? undefined : view.editor,
    song: view.song,
    collection: view.collection,
    preview: view.previewId,
    archived: view.archived ? '1' : undefined,
    key: filters?.key,
    tab: filters?.tab === 'all_songs' ? undefined : filters?.tab,
    order: filters?.descending ? 'desc' : undefined,
    page: filters?.page ? String(filters.page + 1) : undefined,
  })) {
    if (value) {
      params.set(key, value);
    }
  }
  return params.size ? `${path}?${params.toString()}` : path;
}

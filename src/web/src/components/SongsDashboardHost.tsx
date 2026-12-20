'use client';

import type { SongsActions, SongsSection, SongsView } from '@sundae/app-songs/contracts';
import { SongsWorkspace } from '@sundae/app-songs/ui/web';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';

function linkTo(view: SongsView, path = window.location.pathname) {
  const url = new URL(path, window.location.origin);
  for (const [key, value] of Object.entries({
    new: view.editor === 'new' ? '1' : undefined,
    edit: view.editor === 'new' ? undefined : view.editor,
    song: view.song,
    collection: view.collection,
    archived: view.archived ? '1' : undefined,
  })) {
    if (value) {
      url.searchParams.set(key, value);
    }
  }
  return url.href;
}

type HostProps = {
  section: SongsSection;
  churchName: string;
  actions: SongsActions;
  storageKey: string;
};

function Workspace(props: HostProps) {
  const params = useSearchParams();
  const edit = params.get('edit');
  const editing = edit === 'song' || edit === 'details' ? edit : undefined;
  // Keep fragments of private lyrics out of browser history and server logs.
  const [search, setSearch] = useState('');
  useEffect(() => {
    // A restored arrangement may not match the search from the page we just left.
    function clearSearch() {
      setSearch('');
    }
    window.addEventListener('popstate', clearSearch);
    return () => {
      window.removeEventListener('popstate', clearSearch);
    };
  }, []);
  return (
    <SongsWorkspace
      {...props}
      getLink={linkTo}
      getCollectionEntryLink={(collection, song) =>
        linkTo({ collection, song }, `${window.location.pathname.replace(/\/$/u, '')}/collections`)
      }
      view={{
        search,
        editor: params.get('new') === '1' ? 'new' : editing,
        song: params.get('song') ?? undefined,
        collection: params.get('collection') ?? undefined,
        archived: params.get('archived') === '1',
      }}
      onNavigate={(view, options) => {
        setSearch(view.search ?? '');
        const url = linkTo(view);
        if (url === window.location.href) {
          return;
        }
        if (options?.replace) {
          window.history.replaceState(null, '', url);
        } else {
          window.history.pushState(null, '', url);
        }
      }}
    />
  );
}

export function SongsDashboardHost(props: HostProps) {
  return <Workspace key={`${props.storageKey}.${props.section}`} {...props} />;
}

'use client';

import type { SongsActions, SongsSection, SongsView } from '@sundae/app-songs/contracts';
import { SongsWorkspace } from '@sundae/app-songs/ui/web';
import { useSearchParams } from 'next/navigation';
import { songsPath, songsView } from '@/libs/SongsNavigation';
import { usePrivateSearch } from './useDashboardHistory';

function linkTo(view: SongsView) {
  return new URL(songsPath(window.location.pathname, view), window.location.origin).href;
}

export function SongsDashboardHost(props: {
  section: SongsSection;
  churchName: string;
  actions: SongsActions;
  storageKey: string;
  collectionsPath: string;
}) {
  const params = useSearchParams();
  const { search, navigate } = usePrivateSearch(props.storageKey);
  return (
    <SongsWorkspace
      key={`${props.storageKey}.${props.section}`}
      {...props}
      getLink={linkTo}
      getCollectionEntryLink={(collection, song) =>
        songsPath(props.collectionsPath, { collection, song })
      }
      view={{ ...songsView(params), search }}
      onNavigate={(view, options) => {
        navigate({ url: linkTo(view), search: view.search, replace: options?.replace });
      }}
    />
  );
}

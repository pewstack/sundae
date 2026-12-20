'use client';

import type { SongsSection, SongsView } from '@sundae/app-songs/contracts';
import { SongsWorkspace } from '@sundae/app-songs/ui/web';
import { useSearchParams } from 'next/navigation';

function linkTo(view: SongsView) {
  const url = new URL(window.location.href);
  for (const [key, value] of Object.entries({ q: view.search, song: view.song, set: view.set })) {
    if (value) {
      url.searchParams.set(key, value);
    } else {
      url.searchParams.delete(key);
    }
  }
  return url.href;
}

export function SongsDashboardHost(props: {
  section: SongsSection;
  canEdit: boolean;
  storageKey: string;
}) {
  const params = useSearchParams();
  return (
    <SongsWorkspace
      key={props.storageKey}
      {...props}
      getLink={linkTo}
      view={{
        search: params.get('q') ?? '',
        song: params.get('song') ?? undefined,
        set: params.get('set') ?? undefined,
      }}
      onNavigate={(view, options) => {
        const url = linkTo(view);
        if (options?.replace) {
          window.history.replaceState(null, '', url);
        } else {
          window.history.pushState(null, '', url);
        }
      }}
    />
  );
}

'use client';

import type { SongPlanActions } from '@sundae/app-planner/contracts';
import { AddToPlan, SongHistoryPanel } from '@sundae/app-planner/ui/web';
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
  planner?: SongPlanActions;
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
      renderSongExtras={(song, performanceKey) =>
        props.planner && !song.archived
          ? {
              chartFooter: (
                <div className="grid gap-3 print:hidden">
                  <SongHistoryPanel
                    key={song.songId}
                    songId={song.songId}
                    load={props.planner.history}
                  />
                  <AddToPlan
                    key={song.revisionId}
                    actions={props.planner}
                    song={song}
                    performanceKey={performanceKey}
                  />
                </div>
              ),
              files: null,
            }
          : null
      }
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

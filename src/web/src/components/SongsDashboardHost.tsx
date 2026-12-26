'use client';

import type {
  SessionHost,
  SessionResult,
  SongFiles,
  SongsActions,
  SongsSection,
  SongsView,
} from '@sundae/app-songs/contracts';
import { SongsWorkspace } from '@sundae/app-songs/ui/web';
import { useSearchParams } from 'next/navigation';
import type { SongsScope } from '@/libs/SongsAccess';
import { downloadHost, prepareReader } from '@/libs/SongsDownloads';
import { songsPath, songsView } from '@/libs/SongsNavigation';
import { storagePath } from '@/libs/StoragePaths';
import { usePrivateSearch } from './useDashboardHistory';

function linkTo(view: SongsView) {
  return new URL(songsPath(window.location.pathname, view), window.location.origin).href;
}

function sessionHost(scope: SongsScope): SessionHost {
  return async (request, signal) => {
    const timeout = AbortSignal.timeout(5000);
    const response = await fetch('/api/songs/session', {
      method: 'POST',
      cache: 'no-store',
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      keepalive: request.type === 'end',
      headers: {
        'Content-Type': 'application/json',
        'X-Organization-Id': scope.organizationId,
        'X-Church-Id': scope.churchId,
        'X-User-Id': scope.userId,
      },
      body: JSON.stringify(request),
    });
    if (response.status === 403) {
      return { status: 'unavailable' };
    }
    if (!response.ok) {
      throw new Error('Session unavailable');
    }
    const result: SessionResult = await response.json();
    return result;
  };
}

function songFiles(scope: SongsScope): SongFiles {
  return {
    getUrl: (key, chart) => {
      const params = new URLSearchParams({ revisionId: chart.revisionId, ...chart.pin });
      return `${storagePath(key)}?${params}`;
    },
    change: async (change) => {
      const body = new FormData();
      for (const [field, value] of Object.entries(change)) {
        body.set(field, value);
      }
      const response = await fetch('/api/songs/attachments', {
        method: 'PUT',
        headers: {
          'X-Organization-Id': scope.organizationId,
          'X-Church-Id': scope.churchId,
          'X-User-Id': scope.userId,
        },
        body,
      });
      switch (response.status) {
        case 204: {
          return 'ok';
        }
        case 400:
        case 413: {
          return 'invalid';
        }
        case 403:
        case 404: {
          return 'unavailable';
        }
        case 409: {
          return 'full';
        }
        default: {
          return 'failed';
        }
      }
    },
  };
}

export function SongsDashboardHost(props: {
  section: SongsSection;
  fileScope: SongsScope;
  churchName: string;
  actions: SongsActions;
  storageKey: string;
  collectionsPath: string;
}) {
  const params = useSearchParams();
  const files = songFiles(props.fileScope);
  const current = songsView(params);
  const { search, criteria, navigate } = usePrivateSearch(props.storageKey);
  return (
    <SongsWorkspace
      key={`${props.storageKey}.${props.section}`}
      {...props}
      files={files}
      session={sessionHost(props.fileScope)}
      downloads={{
        ...downloadHost,
        scope: props.fileScope,
        prepare: prepareReader,
        file: async ({ key, chart, signal }) => {
          const response = await fetch(files.getUrl(key, chart), {
            cache: 'no-store',
            redirect: 'error',
            signal,
          });
          if (!response.ok) {
            throw new Error('Attachment unavailable');
          }
          return await response.blob();
        },
      }}
      getLink={linkTo}
      getCollectionEntryLink={(collection, song) =>
        songsPath(props.collectionsPath, { collection, song })
      }
      view={{ ...current, search, filters: current.filters && { ...current.filters, criteria } }}
      onNavigate={(view, options) => {
        navigate({
          url: linkTo(view),
          search: view.search,
          criteria: view.filters?.criteria,
          replace: options?.replace,
        });
      }}
    />
  );
}

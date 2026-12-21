import type {
  SongsActions,
  SongsChange,
  SongsChangeQuery,
  SongsQuery,
} from '@sundae/app-songs/contracts';
import { songsApp } from '@sundae/app-songs/definition';
import {
  canReadChart,
  changeSongs,
  lookupSong,
  readPublicCollectionIds,
  readSongs,
} from '@sundae/app-songs/queries';
import { allows } from '@sundae/libs/registry';
import { notFound } from 'next/navigation';
import { songsCollectionsSection } from '@/libs/AppMenus';
import { appRuntime } from '@/libs/AppRuntime';
import { appCatalog } from '@/libs/Apps';
import { getSession } from '@/libs/Auth';
import { getChurchSettings } from '@/libs/ChurchApps';
import type { DashboardParams } from '@/libs/DashboardContext';
import { getDashboardSession, getWorkspace } from '@/libs/DashboardContext';
import { churchSegment, workspacePath } from '@/libs/DashboardPaths';
import { getSongPlanActions } from '@/libs/PlannerAccess';
import { getOrganizations } from '@/libs/WorkspaceSelection';

type Target = DashboardParams & { organizationId: string; churchId: string; userId: string };

// Recheck the URL and the original account even if the session changed in another tab.
async function resolveAccess(target: Target) {
  const session = await getSession();
  if (!appCatalog.offers(songsApp.id) || session?.user.id !== target.userId) {
    return null;
  }
  const organizations = await getOrganizations(target.userId);
  if (
    !organizations.some(
      (org) => org.id === target.organizationId && org.slug === target.organizationSlug,
    )
  ) {
    return null;
  }
  const settings = await getChurchSettings(target);
  const resource = songsApp.permissions[0].key;
  if (
    !settings ||
    churchSegment(settings.church.slug) !== target.churchSlug ||
    !settings.apps.some((app) => app.id === songsApp.id) ||
    !allows(settings.permissions, { [resource]: ['read'] })
  ) {
    return null;
  }

  return {
    db: appRuntime.db,
    userId: target.userId,
    churchId: settings.church.id,
    canEdit: allows(settings.permissions, { [resource]: ['write'] }),
  };
}

async function requestSongs(target: Target, query: SongsQuery): ReturnType<SongsActions['read']>;
async function requestSongs(
  target: Target,
  query: SongsChangeQuery,
  change: SongsChange,
): ReturnType<SongsActions['change']>;
async function requestSongs(target: Target, query: SongsQuery | null, change?: SongsChange) {
  try {
    const access = await resolveAccess(target);
    if (!access) {
      return { status: 'unavailable' } as const;
    }
    if (change !== undefined) {
      if (!access.canEdit && change?.type !== 'preferences') {
        return { status: 'unavailable' } as const;
      }
      const result = await changeSongs({ ...access, change });
      if (typeof result === 'object') {
        return { status: 'preferences', canEdit: access.canEdit, ...result } as const;
      }
      if (result !== 'ok') {
        return { status: result };
      }
    }
    if (query === null) {
      return { status: 'saved' } as const;
    }
    return {
      status: 'ok',
      snapshot: await readSongs({ ...access, query }),
      canEdit: access.canEdit,
    } as const;
  } catch {
    // Drizzle errors can include the entire chart in their query parameters.
    appRuntime.logger.error('Songs request failed');
    return { status: 'failed' } as const;
  }
}

export async function getSongsAccess(params: DashboardParams) {
  const { church, root } = await getWorkspace(params);
  const session = await getDashboardSession(params.locale);
  if (!church) {
    notFound();
  }
  const target = {
    ...params,
    userId: session.user.id,
    organizationId: church.organizationId,
    churchId: church.id,
  };
  if (!(await resolveAccess(target))) {
    notFound();
  }

  const actions: SongsActions = {
    read: async (query) => {
      'use server';
      return await requestSongs(target, query);
    },
    lookup: async (query) => {
      'use server';
      const access = await resolveAccess(target);
      return access ? await lookupSong({ ...access, query }) : null;
    },
    change: async (change, query) => {
      'use server';
      return await requestSongs(target, query, change);
    },
    verify: async () => {
      'use server';
      const access = await resolveAccess(target);
      return access ? { publicCollectionIds: await readPublicCollectionIds(access) } : null;
    },
    verifyChart: async (chart) => {
      'use server';
      const access = await resolveAccess(target);
      if (!access) {
        return 'unavailable';
      }
      return (await canReadChart({ ...access, chart })) ? 'ok' : 'missing_record';
    },
  };
  return {
    actions,
    planner: await getSongPlanActions(target),
    collectionsPath: workspacePath(root, songsCollectionsSection.path),
    churchName: church.name,
    storageKey: `sundae.songs.recovery.${session.user.id}.${church.id}`,
  };
}

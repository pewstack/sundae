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
  exportUsage,
  lookupSong,
  readPublicCollectionIds,
  readSongs,
} from '@sundae/app-songs/queries';
import { allows } from '@sundae/libs/registry';
import { notFound, unstable_rethrow } from 'next/navigation';
import { songsCollectionsSection } from '@/libs/AppMenus';
import { appRuntime } from '@/libs/AppRuntime';
import { appCatalog } from '@/libs/Apps';
import { getSession } from '@/libs/Auth';
import { getChurchSettings } from '@/libs/ChurchApps';
import type { DashboardParams } from '@/libs/DashboardContext';
import { getDashboardSession, getWorkspace } from '@/libs/DashboardContext';
import { churchPath, churchSegment } from '@/libs/DashboardPaths';
import { storagePath } from '@/libs/StoragePaths';
import { getOrganizations } from '@/libs/WorkspaceSelection';

export type SongsScope = { organizationId: string; churchId: string; userId: string };
type Target = DashboardParams & SongsScope;

function named(value: unknown) {
  return typeof value === 'string' ? value : undefined;
}

/**
 * Describes a failure without the chart text Drizzle keeps in its query parameters.
 * @param error - The thrown value, usually a Drizzle or Postgres error.
 * @returns The error and cause types, the Postgres code and the failing constraint.
 */
function failureDetails(error: unknown) {
  const cause: unknown = error instanceof Error ? error.cause : undefined;
  return {
    error: error instanceof Error ? error.name : typeof error,
    cause: cause instanceof Error ? cause.name : undefined,
    // Postgres reports the error class and the constraint by name, never a value.
    code: named(cause && typeof cause === 'object' ? Reflect.get(cause, 'code') : undefined),
    constraint: named(
      cause && typeof cause === 'object' ? Reflect.get(cause, 'constraint') : undefined,
    ),
  };
}

export async function getSongsChurchAccess(target: SongsScope) {
  const session = await getSession();
  if (!appCatalog.offers(songsApp.id) || session?.user.id !== target.userId) {
    return null;
  }
  const settings = await getChurchSettings(target);
  const resource = songsApp.permissions[0].key;
  if (
    !settings ||
    !settings.apps.some((app) => app.id === songsApp.id) ||
    !allows(settings.permissions, { [resource]: ['read'] })
  ) {
    return null;
  }

  return {
    db: appRuntime.db,
    userId: target.userId,
    churchId: settings.church.id,
    churchSlug: churchSegment(settings.church.slug),
    canEdit: allows(settings.permissions, { [resource]: ['write'] }),
  };
}

// Recheck the URL and the original account even if the session changed in another tab.
async function resolveAccess(target: Target) {
  const access = await getSongsChurchAccess(target);
  if (!access || access.churchSlug !== target.churchSlug) {
    return null;
  }
  const organizations = await getOrganizations(target.userId);
  return organizations.some(
    (org) => org.id === target.organizationId && org.slug === target.organizationSlug,
  )
    ? access
    : null;
}

async function requestSongs(target: Target, query: SongsQuery): ReturnType<SongsActions['read']>;
async function requestSongs(
  target: Target,
  query: SongsChangeQuery,
  change: SongsChange,
): ReturnType<SongsActions['change']>;
async function requestSongs(target: Target, query: SongsQuery | null, change?: SongsChange) {
  const request = change ? `change ${change.type}` : (query?.section ?? 'read');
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
  } catch (error) {
    // Let a redirect or a not-found response through instead of reporting it as a failure.
    unstable_rethrow(error);
    // Drizzle errors can include the entire chart in their query parameters, so report
    // only the names Postgres assigns: never a message, a stack or a query value.
    appRuntime.logger.error('Songs request failed', {
      request,
      churchId: target.churchId,
      ...failureDetails(error),
    });
    return { status: 'failed' } as const;
  }
}

export async function getSongsAccess(params: DashboardParams) {
  const { church, churchRoot } = await getWorkspace(params);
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
    exportUsage: async (query) => {
      'use server';
      const access = await resolveAccess(target);
      if (!access?.canEdit) {
        return null;
      }
      const key = await exportUsage({
        ...access,
        runtime: appRuntime,
        organizationId: target.organizationId,
        query,
      });
      return key ? storagePath(key) : null;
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
    fileScope: {
      userId: target.userId,
      organizationId: target.organizationId,
      churchId: target.churchId,
    },
    collectionsPath: churchPath(churchRoot, songsCollectionsSection.path),
    churchName: church.name,
    storageKey: `sundae.songs.recovery.${session.user.id}.${church.id}`,
  };
}

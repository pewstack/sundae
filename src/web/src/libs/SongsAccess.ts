import type { SongsActions, SongsChange } from '@sundae/app-songs/contracts';
import { songsApp } from '@sundae/app-songs/definition';
import { changeCollection, readCollection } from '@sundae/app-songs/queries';
import { allows } from '@sundae/libs/registry';
import { notFound } from 'next/navigation';
import { appRuntime } from '@/libs/AppRuntime';
import { appCatalog } from '@/libs/Apps';
import { getSession } from '@/libs/Auth';
import { getChurchSettings } from '@/libs/ChurchApps';
import type { DashboardParams } from '@/libs/DashboardContext';
import { getDashboardSession, getOrganizations, getWorkspace } from '@/libs/DashboardContext';
import { churchSegment } from '@/libs/DashboardPaths';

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

async function requestCollection(target: Target): ReturnType<SongsActions['read']>;
async function requestCollection(
  target: Target,
  change: SongsChange,
): ReturnType<SongsActions['change']>;
async function requestCollection(target: Target, change?: SongsChange) {
  try {
    const access = await resolveAccess(target);
    if (!access) {
      return { status: 'unavailable' } as const;
    }
    if (change !== undefined) {
      if (!access.canEdit && change?.type !== 'draft' && change?.type !== 'preferences') {
        return { status: 'unavailable' } as const;
      }
      const status = await changeCollection({ ...access, change });
      if (status !== 'ok') {
        return { status };
      }
      if (change.type === 'preferences') {
        return { status: 'preferences', canEdit: access.canEdit } as const;
      }
    }
    return {
      status: 'ok',
      collection: await readCollection(access),
      canEdit: access.canEdit,
    } as const;
  } catch {
    // Drizzle errors can include the entire private chart in their query parameters.
    appRuntime.logger.error('Songs request failed');
    return { status: 'failed' } as const;
  }
}

export async function getSongsAccess(params: DashboardParams) {
  const { church } = await getWorkspace(params);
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
    read: async () => {
      'use server';
      return await requestCollection(target);
    },
    change: async (change) => {
      'use server';
      return await requestCollection(target, change);
    },
    verify: async () => {
      'use server';
      return Boolean(await resolveAccess(target));
    },
  };
  return {
    actions,
    churchName: church.name,
    storageKey: `sundae.songs.recovery.${session.user.id}.${church.id}`,
  };
}

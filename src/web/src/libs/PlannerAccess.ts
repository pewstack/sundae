import type {
  MusicActions,
  Plan,
  PlannerActions,
  PlannerView,
  SongPlanActions,
} from '@sundae/app-planner/contracts';
import { plannerApp } from '@sundae/app-planner/definition';
import {
  changePlanner,
  readPlanner,
  readPlannerMusic,
  readSongDestinations,
} from '@sundae/app-planner/queries';
import { songsApp } from '@sundae/app-songs/definition';
import { changeSongs, lookupSong, readCollectionChoices } from '@sundae/app-songs/queries';
import { allows } from '@sundae/libs/registry';
import { revalidatePath } from 'next/cache';
import { notFound } from 'next/navigation';
import { appRuntime } from '@/libs/AppRuntime';
import { appCatalog } from '@/libs/Apps';
import { getSession } from '@/libs/Auth';
import { getChurchSettings } from '@/libs/ChurchApps';
import type { DashboardParams } from '@/libs/DashboardContext';
import { getDashboardSession, getWorkspace } from '@/libs/DashboardContext';

type Target = DashboardParams & { userId: string; organizationId: string; churchId: string };

// Bind IDs on the server and re-resolve the original slugs, account and grants per request.
async function resolveAccess(target: Target) {
  const session = await getSession();
  if (!appCatalog.offers(plannerApp.id) || session?.user.id !== target.userId) {
    return null;
  }
  const { church } = await getWorkspace(target);
  if (church?.id !== target.churchId || church.organizationId !== target.organizationId) {
    return null;
  }
  const settings = await getChurchSettings(target);
  const resource = plannerApp.permissions[0].key;
  if (
    !settings?.apps.some((app) => app.id === plannerApp.id) ||
    !allows(settings.permissions, { [resource]: ['read'] })
  ) {
    return null;
  }
  const library = songsApp.permissions[0].key;
  const songs =
    appCatalog.offers(songsApp.id) &&
    settings.apps.some((app) => app.id === songsApp.id) &&
    allows(settings.permissions, { [library]: ['read'] })
      ? { userId: target.userId, canEdit: allows(settings.permissions, { [library]: ['write'] }) }
      : undefined;
  return {
    songs,
    db: appRuntime.db,
    churchId: church.id,
    canEdit: allows(settings.permissions, { [resource]: ['write'] }),
  };
}

async function resolveLibrary(target: Target) {
  const access = await resolveAccess(target);
  return access?.canEdit && access.songs
    ? { db: access.db, churchId: access.churchId, ...access.songs }
    : null;
}

function musicActions(target: Target, plan: Pick<Plan, 'id' | 'version'>): MusicActions {
  return {
    lookup: async (query) => {
      'use server';
      const current = await resolveAccess(target);
      if (!current?.canEdit || !current.songs) {
        return null;
      }
      const result = await lookupSong({
        db: current.db,
        churchId: current.churchId,
        ...current.songs,
        query,
      });
      // Archival removes the song from library lookup. Only the exact pin in
      // the server-bound draft can still be previewed by a library reader.
      if (query.type === 'revision' && result.type === 'revision' && !result.song) {
        const music = await readPlannerMusic({
          ...current,
          target: plan,
          previewId: query.revisionId,
        });
        return { type: 'revision', song: music?.charts[0] };
      }
      return result;
    },
    collections: async () => {
      'use server';
      const library = await resolveLibrary(target);
      return library ? await readCollectionChoices(library) : null;
    },
    rehearse: async () => {
      'use server';
      const current = await resolveAccess(target);
      return current ? await readPlannerMusic({ ...current, target: plan }) : null;
    },
    preferences: async (edit) => {
      'use server';
      const library = await resolveLibrary(target);
      if (!library) {
        return null;
      }
      const result = await changeSongs({ ...library, change: { type: 'preferences', edit } });
      return typeof result === 'object' ? result.preferences : null;
    },
  };
}

function revalidatePlanner() {
  revalidatePath('/[locale]/(auth)/(dashboard)/[organizationSlug]/[churchSlug]/planner', 'layout');
}

export async function getSongPlanActions(target: Target): Promise<SongPlanActions | undefined> {
  if (!(await resolveLibrary(target))) {
    return undefined;
  }
  return {
    plans: async () => {
      'use server';
      const current = await resolveAccess(target);
      return current?.songs && current.canEdit ? await readSongDestinations(current) : null;
    },
    append: async (change) => {
      'use server';
      const current = await resolveAccess(target);
      if (!current?.songs || !current.canEdit || change?.type !== 'appendSong') {
        return 'unavailable';
      }
      const result = await changePlanner({ ...current, change });
      if (result === 'ok') {
        revalidatePlanner();
      }
      return result;
    },
  };
}

export async function getPlannerAccess(params: DashboardParams, view?: PlannerView | 'templates') {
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
  const access = await resolveAccess(target);
  if (!access) {
    notFound();
  }
  const snapshot = await readPlanner({ ...access, view });
  if (!snapshot) {
    notFound();
  }
  const { canEdit } = access;
  const { active } = snapshot;
  const actions: PlannerActions = {
    music:
      access.songs && canEdit && active
        ? musicActions(target, { id: active.id, version: active.version })
        : undefined,
    change: async (change) => {
      'use server';
      const current = await resolveAccess(target);
      if (!current?.canEdit) {
        return 'unavailable';
      }
      try {
        const status = await changePlanner({ ...current, change });
        if (status === 'ok') {
          revalidatePlanner();
        }
        return status;
      } catch {
        // Query parameters can include private planning notes.
        appRuntime.logger.error('Planner change failed');
        return 'failed';
      }
    },
    verify: async () => {
      'use server';
      const current = await resolveAccess(target);
      return current && (!canEdit || current.canEdit) ? { music: Boolean(current.songs) } : null;
    },
  };
  return {
    actions,
    canEdit,
    snapshot,
    churchName: church.name,
    workspaceKey: `${target.userId}.${target.churchId}`,
  };
}

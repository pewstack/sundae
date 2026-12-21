import type {
  MusicActions,
  PlanSource,
  PlannerActions,
  PlannerView,
  SongPlanActions,
} from '@sundae/app-planner/contracts';
import { plannerApp } from '@sundae/app-planner/definition';
import {
  changePlanner,
  planStatus,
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
    publisher: allows(settings.permissions, { [plannerApp.permissions[1].key]: ['write'] })
      ? { id: session.user.id, name: session.user.name }
      : undefined,
    canEdit: allows(settings.permissions, { [resource]: ['write'] }),
  };
}

async function resolveLibrary(target: Target) {
  const access = await resolveAccess(target);
  return access?.canEdit && access.songs
    ? { db: access.db, churchId: access.churchId, ...access.songs }
    : null;
}

function musicActions(target: Target, plan: PlanSource): MusicActions {
  return {
    lookup: async (query) => {
      'use server';
      const current = await resolveAccess(target);
      if (plan.source !== 'draft' || !current?.canEdit || !current.songs) {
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
      const library = plan.source === 'draft' ? await resolveLibrary(target) : null;
      return library ? await readCollectionChoices(library) : null;
    },
    rehearse: async () => {
      'use server';
      const current = await resolveAccess(target);
      return current ? await readPlannerMusic({ ...current, target: plan }) : null;
    },
    preferences: async (edit) => {
      'use server';
      const current = await resolveAccess(target);
      if (!current?.songs) {
        return null;
      }
      const status = await planStatus({ ...current, target: plan });
      if (!status?.music) {
        return null;
      }
      if (status.changed) {
        return 'changed';
      }
      const result = await changeSongs({
        db: current.db,
        churchId: current.churchId,
        ...current.songs,
        change: { type: 'preferences', edit },
      });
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
  const published = !canEdit || (view !== 'templates' && view?.published);
  const { active } = snapshot;
  const source: PlanSource | undefined = active && {
    id: active.id,
    version: active.version,
    source: published ? 'published' : 'draft',
  };
  const actions: PlannerActions = {
    music:
      access.songs && source && !active?.cancelled && !active?.archived
        ? musicActions(target, source)
        : undefined,
    change: async (change) => {
      'use server';
      const current = await resolveAccess(target);
      if (published || !current?.canEdit) {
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
      if (!current || (!published && !current.canEdit)) {
        return null;
      }
      return source
        ? await planStatus({ ...current, target: source })
        : {
            music: Boolean(current.songs),
            changed: false,
          };
    },
  };
  return {
    actions,
    canEdit,
    canPublish: Boolean(access.publisher) && canEdit,
    snapshot,
    churchName: church.name,
    workspaceKey: `${target.userId}.${target.churchId}.${active?.id ?? ''}.${published ? 'published' : 'draft'}`,
  };
}

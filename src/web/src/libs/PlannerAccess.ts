import type {
  CandidateAction,
  CompletionActions,
  HistoryAction,
  OverviewActions,
  OverviewView,
  CalendarAction,
  ScheduleAction,
  MusicActions,
  PlanSource,
  PositionWarnings,
  PlannerActions,
  PlannerSnapshot,
  PlannerView,
  SongPlanActions,
} from '@sundae/app-planner/contracts';
import { plannerApp } from '@sundae/app-planner/definition';
import {
  readMusicHistory,
  recallKey,
  saveCompletion,
  changePlanner,
  copyItems,
  readOverview,
  planBatch,
  calendarGeneration,
  changeCalendar,
  changeSchedule,
  readCandidates,
  readOpenings,
  readPersonalSchedule,
  planStatus,
  readPlanner,
  readPlannerMusic,
  readSongDestinations,
} from '@sundae/app-planner/queries';
import { songsApp } from '@sundae/app-songs/definition';
import { changeSongs, lookupSong, readCollectionChoices } from '@sundae/app-songs/queries';
import { allows } from '@sundae/libs/registry';
import { hasLocale } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import { revalidatePath } from 'next/cache';
import { notFound } from 'next/navigation';
import { appRuntime } from '@/libs/AppRuntime';
import { appCatalog } from '@/libs/Apps';
import { getSession } from '@/libs/Auth';
import { getChurchSettings } from '@/libs/ChurchApps';
import type { DashboardParams } from '@/libs/DashboardContext';
import { getDashboardSession, getWorkspace } from '@/libs/DashboardContext';
import { emailConfigured, sendEmail } from '@/libs/Email';
import { routing } from '@/libs/I18nRouting';
import { getBaseUrl, getI18nPath } from '@/utils/Helpers';

type Target = DashboardParams & {
  userId: string;
  organizationId: string;
  churchId: string;
};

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
  const canEdit = allows(settings.permissions, { [resource]: ['write'] });
  const library = songsApp.permissions[0].key;
  const songs =
    appCatalog.offers(songsApp.id) &&
    settings.apps.some((app) => app.id === songsApp.id) &&
    allows(settings.permissions, { [library]: ['read'] })
      ? { userId: target.userId, canEdit: allows(settings.permissions, { [library]: ['write'] }) }
      : undefined;
  return {
    songs,
    coordinatorId:
      canEdit && allows(settings.permissions, { [plannerApp.permissions[2].key]: ['write'] })
        ? target.userId
        : undefined,
    db: appRuntime.db,
    churchId: church.id,
    publisher:
      canEdit && allows(settings.permissions, { [plannerApp.permissions[1].key]: ['write'] })
        ? { id: session.user.id, name: session.user.name }
        : undefined,
    canEdit,
  };
}

async function resolveLibrary(target: Target) {
  const access = await resolveAccess(target);
  return access?.canEdit && access.songs
    ? { db: access.db, churchId: access.churchId, ...access.songs }
    : null;
}

function historyAction(target: Target): HistoryAction {
  return async (songId) => {
    'use server';
    const current = await resolveAccess(target);
    return current && typeof songId === 'string'
      ? await readMusicHistory({ ...current, songId })
      : null;
  };
}

function musicActions(options: {
  target: Target;
  plan?: PlanSource;
  hasLibrary: boolean;
  active?: { cancelled: boolean; archived: boolean };
}): MusicActions | undefined {
  const { target, plan, active } = options;
  if (!options.hasLibrary || !plan || !active || active.cancelled || active.archived) {
    return undefined;
  }
  return {
    history: plan.source === 'draft' ? historyAction(target) : undefined,
    recall: async (input) => {
      'use server';
      const current = await resolveAccess(target);
      return current ? await recallKey({ ...current, target: plan, input }) : null;
    },
    lookup: async (query) => {
      'use server';
      const current = await resolveAccess(target);
      if (!current?.canEdit || !current.songs || (plan.source !== 'draft' && !current.publisher)) {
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
    history: historyAction(target),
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

async function workspace(params: DashboardParams) {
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
  return { churchName: church.name, target, access, user: session.user };
}

function scheduleAction(
  target: Target,
  draft?: { id: string; reviewedWarnings: PositionWarnings[] },
): ScheduleAction {
  return async (change) => {
    'use server';
    const current = await resolveAccess(target);
    const personal = change?.type === 'availability' || change?.type === 'respond';
    if (
      !current ||
      (draft ? personal || !current.coordinatorId || change?.id !== draft.id : !personal)
    ) {
      return 'unavailable';
    }
    try {
      const result = await changeSchedule({
        ...current,
        userId: target.userId,
        locale: target.locale,
        reviewedWarnings: draft?.reviewedWarnings,
        change,
        dispatch: async ({ to, locale, reminder, idempotencyKey }) => {
          if (
            !hasLocale(routing.locales, locale) ||
            !target.organizationSlug ||
            !target.churchSlug
          ) {
            return 'failed';
          }
          const t = await getTranslations({ locale, namespace: 'Planner' });
          const path = getI18nPath(
            `/${encodeURIComponent(target.organizationSlug)}/${encodeURIComponent(target.churchSlug)}/planner/my-schedule`,
            locale,
          );
          const link = new URL(path, getBaseUrl()).href;
          return await sendEmail({
            to,
            idempotencyKey,
            subject: t(reminder ? 'reminder_subject' : 'request_subject'),
            text: t(reminder ? 'reminder_body' : 'request_body', { link }),
          });
        },
      });
      if (result === 'ok') {
        revalidatePlanner();
      }
      return result;
    } catch {
      appRuntime.logger.error('Planner schedule change failed');
      return 'failed';
    }
  };
}

export async function getScheduleAccess(params: DashboardParams, view: 'personal' | 'openings') {
  const { churchName, target, access, user } = await workspace(params);
  const scope = { ...access, userId: target.userId };
  if (view === 'openings') {
    const openings = access.coordinatorId && (await readOpenings(scope));
    if (!openings) {
      notFound();
    }
    return { churchName, openings };
  }
  const personal = await readPersonalSchedule(scope);
  if (!personal) {
    notFound();
  }
  const onCalendar: CalendarAction = async (operation) => {
    'use server';
    const current = await resolveAccess(target);
    if (!current) {
      return null;
    }
    const token = await changeCalendar({
      ...current,
      userId: target.userId,
      locale: target.locale,
      operation,
    });
    if (token === null) {
      return null;
    }
    revalidatePlanner();
    if (!token) {
      return 'revoked';
    }
    return {
      url: new URL(`/api/planner/calendar.ics?token=${token}`, getBaseUrl()).href,
      generation: await calendarGeneration({ token }),
    };
  };
  return {
    churchName,
    personal,
    verificationEmail: emailConfigured && !user.emailVerified ? user.email : undefined,
    onChange: scheduleAction(target),
    onCalendar,
    accountKey: JSON.stringify([target.churchId, target.userId]),
  };
}

export async function getMusicHistory(params: DashboardParams) {
  const { churchName, access } = await workspace(params);
  const history = await readMusicHistory(access);
  if (!history) {
    notFound();
  }
  return { churchName, history };
}

function completionActions(target: Target, source: PlanSource): CompletionActions {
  return {
    save: async (input) => {
      'use server';
      const current = await resolveAccess(target);
      if (!current?.publisher) {
        return 'unavailable';
      }
      const result = await saveCompletion({ ...current, target: source, input });
      if (result === 'ok') {
        revalidatePlanner();
      }
      return result;
    },
  };
}

function candidateAction(target: Target, draft: PlanSource): CandidateAction {
  return async (request) => {
    'use server';
    const current = await resolveAccess(target);
    if (!current?.coordinatorId || request?.id !== draft.id || request.version !== draft.version) {
      return null;
    }
    try {
      return await readCandidates({
        db: current.db,
        churchId: current.churchId,
        userId: current.coordinatorId,
        request,
      });
    } catch {
      // Database errors can include the private roster in their query parameters.
      throw new Error('Planner candidate lookup failed');
    }
  };
}

function workspaceView(
  view: PlannerView | 'templates' | undefined,
  snapshot: PlannerSnapshot,
): PlannerView | undefined {
  if (!view || view === 'templates') {
    return undefined;
  }
  // Keep stale item and position IDs for the authorized panel to report a missing target.
  if (view.panel === 'teams' && !snapshot.team) {
    const { panel: _panel, positionId: _position, ...order } = view;
    return order;
  }
  const { active } = snapshot;
  if (
    view.panel === 'music' &&
    (!active ||
      active.cancelled ||
      active.archived ||
      !active.order.items.some((item) => item.kind === 'song'))
  ) {
    return { ...view, panel: 'order' };
  }
  return view;
}

// A filtered index can show coverage without loading a plan or its roster.
function showsStaffing(snapshot: PlannerSnapshot) {
  return (
    Boolean(snapshot.team ?? snapshot.musicians) ||
    snapshot.plans.some((row) => row.coverage) ||
    Boolean(snapshot.leaders?.some((choice) => choice.leader !== choice.name))
  );
}

export async function getPlannerAccess(params: DashboardParams, view?: PlannerView | 'templates') {
  const { churchName, target, access } = await workspace(params);
  const snapshot = await readPlanner({ ...access, view });
  if (!snapshot) {
    notFound();
  }
  const { canEdit } = access;
  const selected = workspaceView(view, snapshot);
  const published = !canEdit || Boolean(selected?.published);
  const { active } = snapshot;
  const source: PlanSource | undefined = active && {
    id: active.id,
    version: active.version,
    source: published ? 'published' : 'draft',
  };
  const reviewedWarnings = snapshot.team?.positions
    .filter((entry) => entry.volunteer && !snapshot.team?.withdrawOnly)
    .map(({ id, overlap, unavailable }) => ({ id, overlap, unavailable }));
  const coordinator = showsStaffing(snapshot);
  const reporting = Boolean(snapshot.completions?.length);
  const actions: PlannerActions = {
    candidates:
      source?.source === 'draft' && snapshot.team && !snapshot.team.withdrawOnly
        ? candidateAction(target, source)
        : undefined,
    completion: reporting && source ? completionActions(target, source) : undefined,
    schedule:
      reviewedWarnings && active
        ? scheduleAction(target, { id: active.id, reviewedWarnings })
        : undefined,
    music: musicActions({ target, plan: source, hasLibrary: Boolean(access.songs), active }),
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
      if (
        !current ||
        (!published && !current.canEdit) ||
        (coordinator && !current.coordinatorId) ||
        (reporting && !current.publisher)
      ) {
        return null;
      }
      return source
        ? await planStatus({ ...current, target: source, reviewedWarnings })
        : {
            music: Boolean(current.songs),
            changed: false,
          };
    },
  };
  return {
    actions,
    canEdit,
    canPublish: Boolean(access.publisher),
    view: selected,
    snapshot,
    churchName,
    workspaceKey: `${target.userId}.${target.churchId}.${active?.id ?? ''}.${published ? 'published' : 'draft'}`,
  };
}

export async function getOverviewAccess(params: DashboardParams, view: OverviewView) {
  const { churchName, target, access } = await workspace(params);
  const overview = await readOverview({ ...access, view });
  if (!overview) {
    notFound();
  }
  const actions: OverviewActions = {
    batch: async (input, fingerprint) => {
      'use server';
      const current = await resolveAccess(target);
      if (!current?.canEdit || (input?.type === 'rotate' && !current.coordinatorId)) {
        return 'unavailable';
      }
      const result = await planBatch({ ...current, input, fingerprint });
      if (result === 'ok') {
        revalidatePlanner();
      }
      return result;
    },
    copy: async (input) => {
      'use server';
      const current = await resolveAccess(target);
      if (!current?.canEdit) {
        return 'unavailable';
      }
      const result = await copyItems({ ...current, input });
      if (result === 'ok') {
        revalidatePlanner();
      }
      return result;
    },
  };
  return {
    churchName,
    overview,
    actions: access.canEdit ? actions : undefined,
    workspaceKey: JSON.stringify([
      target.userId,
      target.churchId,
      overview.period,
      overview.compare,
      access.canEdit,
      Boolean(overview.team),
    ]),
  };
}

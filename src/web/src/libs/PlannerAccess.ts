import type {
  MediaActions,
  AutomaticAction,
  LiveActions,
  LiveAudience,
  LiveTime,
  AutomaticResult,
  MatrixReview,
  PresetAction,
  BatchReview,
  CommunicationActions,
  MailingActions,
  Mailing,
  MinistryAction,
  CandidateAction,
  CompletionActions,
  HistoryAction,
  OverviewActions,
  OverviewView,
  OpeningsView,
  CalendarAction,
  ScheduleAction,
  SubstituteAction,
  MusicActions,
  PlanSource,
  ReviewedPosition,
  PlannerActions,
  PlannerSnapshot,
  PlannerView,
  SongPlanActions,
} from '@sundae/app-planner/contracts';
import {
  matchesReview,
  planTarget,
  publicationReview,
  selectablePlans,
  selectionLimit,
} from '@sundae/app-planner/contracts';
import { plannerApp } from '@sundae/app-planner/definition';
import type { PlannerRights } from '@sundae/app-planner/permissions';
import {
  canChangePlan,
  canChangeSchedule,
  personalScheduleChange,
  mayAssign,
  plannerRights,
  restrictRights,
} from '@sundae/app-planner/permissions';
import {
  readRestriction,
  changeSettings,
  searchMedia,
  changeMedia,
  readMusicHistory,
  readLive,
  changeLive,
  changeCommunications,
  readCommunications,
  previewMailing,
  sendMailing,
  readMinistries,
  changeMinistry,
  recallKey,
  readCompletion,
  saveCompletion,
  changePlanner,
  previewReschedule,
  copyItems,
  readOverview,
  readDraft,
  readCopyChoices,
  readCopySources,
  automaticSchedule,
  staffMatrix,
  changePreset,
  planBatch,
  calendarGeneration,
  changeCalendar,
  changeSchedule,
  readCandidates,
  readSubstitutes,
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
import * as z from 'zod';
import { appRuntime } from '@/libs/AppRuntime';
import { appCatalog } from '@/libs/Apps';
import { getSession } from '@/libs/Auth';
import { getChurchSettings } from '@/libs/ChurchApps';
import type { DashboardParams } from '@/libs/DashboardContext';
import { getDashboardSession, getWorkspace } from '@/libs/DashboardContext';
import { churchSegment } from '@/libs/DashboardPaths';
import { emailConfigured, sendEmail } from '@/libs/Email';
import { Env } from '@/libs/Env';
import { routing } from '@/libs/I18nRouting';
import { readPlannerFilters, savePlannerFilters } from '@/libs/PlannerFilters';
import type { FilterNavigation, FilterReference } from '@/libs/PlannerNavigation';
import { getOrganizations } from '@/libs/WorkspaceSelection';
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
  // Page routing can throw or redirect on revocation. Actions need an explicit denial.
  const organizations = await getOrganizations(target.userId);
  if (
    !organizations.some(
      (org) => org.id === target.organizationId && org.slug === target.organizationSlug,
    )
  ) {
    return null;
  }
  const settings = await getChurchSettings(target);
  const grants = plannerRights(settings?.permissions ?? {});
  if (
    !settings ||
    settings.church.id !== target.churchId ||
    churchSegment(settings.church.slug) !== target.churchSlug ||
    !settings.apps.some((app) => app.id === plannerApp.id) ||
    !grants.canRead
  ) {
    return null;
  }
  const rights = restrictRights(
    grants,
    settings.church.role === 'admin'
      ? undefined
      : await readRestriction({
          db: appRuntime.db,
          churchId: target.churchId,
          userId: target.userId,
        }),
  );
  const library = songsApp.permissions[0].key;
  const songs =
    appCatalog.offers(songsApp.id) &&
    settings.apps.some((app) => app.id === songsApp.id) &&
    allows(settings.permissions, { [library]: ['read'] })
      ? { userId: target.userId, canEdit: allows(settings.permissions, { [library]: ['write'] }) }
      : undefined;
  return {
    admin: settings.church.role === 'admin',
    songs,
    userId: target.userId,
    coordinatorId: rights.canViewTeam ? target.userId : undefined,
    db: appRuntime.db,
    churchId: settings.church.id,
    publisher: rights.canPublish ? { id: session.user.id, name: session.user.name } : undefined,
    rights,
  };
}

async function resolveLibrary(target: Target) {
  const access = await resolveAccess(target);
  return access?.rights.canEditOrder && access.songs
    ? { db: access.db, churchId: access.churchId, ...access.songs }
    : null;
}

async function privateRead<Result>(operation: string, query: Promise<Result>) {
  try {
    return await query;
  } catch {
    // Drizzle query parameters can contain the entire roster or private search terms.
    throw new Error(`Planner ${operation} failed`);
  }
}

function historyAction(target: Target): HistoryAction {
  return async (query) => {
    'use server';
    const current = await resolveAccess(target);
    return current?.rights.canViewHistory && current.songs
      ? await privateRead('music history', readMusicHistory({ ...current, query }))
      : null;
  };
}

function filterAction(target: Target): FilterNavigation['saveFilters'] {
  return async (filters) => {
    'use server';
    const current = await resolveAccess(target);
    return current ? await savePlannerFilters(target, filters) : null;
  };
}

function musicActions(options: {
  target: Target;
  plan?: PlanSource;
  hasLibrary: boolean;
  hasHistory: boolean;
  active?: { cancelled: boolean; archived: boolean };
}): MusicActions | undefined {
  const { target, plan, active } = options;
  if (!options.hasLibrary || !plan || !active || active.cancelled || active.archived) {
    return undefined;
  }
  return {
    history: options.hasHistory && plan.source === 'draft' ? historyAction(target) : undefined,
    recall:
      options.hasHistory && plan.source === 'draft'
        ? async (input) => {
            'use server';
            const current = await resolveAccess(target);
            return current?.rights.canViewHistory && current.rights.canEditOrder
              ? await recallKey({ ...current, target: plan, input })
              : null;
          }
        : undefined,
    lookup: async (query) => {
      'use server';
      const current = await resolveAccess(target);
      if (
        !current?.songs ||
        (plan.source === 'draft' ? !current.rights.canEditOrder : !current.rights.canReport)
      ) {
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

function mediaReview(options: {
  media?: MediaActions;
  published: boolean;
  snapshot: PlannerSnapshot;
}) {
  const { media, published, snapshot } = options;
  const { active, types, attachments } = snapshot;
  const serviceTypeVersion =
    !published && active
      ? types.find((type) => type.id === active.serviceTypeId)?.version
      : undefined;
  const publisherFiles = !published && Boolean(attachments?.length);
  const mediaGrant = media ? 'canManageMedia' : publisherFiles && 'canPublish';
  return { mediaGrant, serviceTypeVersion } as const;
}

function libraryActions(
  target: Target,
  published: boolean,
  rights: ReturnType<typeof plannerRights>,
): MediaActions | undefined {
  if (published || !rights.canManageMedia) {
    return undefined;
  }
  return {
    churchId: target.churchId,
    userId: target.userId,
    search: async (input) => {
      'use server';
      const current = await resolveAccess(target);
      return current?.rights.canManageMedia
        ? await privateRead('media library', searchMedia({ ...current, input }))
        : null;
    },
    change: async (change) => {
      'use server';
      const current = await resolveAccess(target);
      if (!current?.rights.canManageMedia) {
        return 'unavailable';
      }
      try {
        const result = await changeMedia({ ...current, storage: appRuntime.storage, change });
        if (result === 'ok' && (change.type === 'attach' || change.type === 'detach')) {
          revalidatePlanner();
        }
        return result;
      } catch {
        appRuntime.logger.error('Planner media change failed');
        return 'failed';
      }
    },
  };
}

async function writePlanner<Input, Result extends AutomaticResult | BatchReview | MatrixReview>(
  write: (input: Input) => Promise<Result>,
  input: Input,
): Promise<Result | 'failed'> {
  try {
    const result = await write(input);
    if (result === 'ok' || (typeof result === 'object' && 'runId' in result)) {
      revalidatePlanner();
    }
    return result;
  } catch {
    // Drizzle errors can include private planning notes and volunteer details in query parameters.
    appRuntime.logger.error('Planner change failed');
    return 'failed';
  }
}

export async function getSongPlanActions(target: Target): Promise<SongPlanActions | undefined> {
  const access = await resolveAccess(target);
  if (!access?.songs || !(access.rights.canEditOrder || access.rights.canViewHistory)) {
    return undefined;
  }
  return {
    history: access.rights.canViewHistory ? historyAction(target) : undefined,
    add: access.rights.canEditOrder
      ? {
          plans: async () => {
            'use server';
            const current = await resolveAccess(target);
            return current?.songs && current.rights.canEditOrder
              ? await readSongDestinations(current)
              : null;
          },
          append: async (change) => {
            'use server';
            const current = await resolveAccess(target);
            if (!current?.songs || !current.rights.canEditOrder || change?.type !== 'appendSong') {
              return 'unavailable';
            }
            return await writePlanner(changePlanner, { ...current, change });
          },
        }
      : undefined,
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
  draft?: { id: string; reviewedWarnings: ReviewedPosition[]; ledPositions: string[] },
): ScheduleAction {
  return async (change) => {
    'use server';
    const current = await resolveAccess(target);
    const personal = personalScheduleChange(change);
    // Restrict scoped actions to the rendered positions. The transaction rechecks leadership.
    const led =
      draft &&
      change &&
      typeof change === 'object' &&
      'positionId' in change &&
      draft.ledPositions.includes(change.positionId);
    if (
      !current ||
      !canChangeSchedule(current.rights, change, led) ||
      (draft
        ? personal || !current.coordinatorId || !('id' in change) || change.id !== draft.id
        : !personal)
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
        renderEmail: async ({ locale, reminder }) => {
          if (
            !hasLocale(routing.locales, locale) ||
            !target.organizationSlug ||
            !target.churchSlug
          ) {
            return null;
          }
          const t = await getTranslations({ locale, namespace: 'Planner' });
          const path = getI18nPath(
            `/${encodeURIComponent(target.organizationSlug)}/${encodeURIComponent(target.churchSlug)}/planner/my-schedule`,
            locale,
          );
          const link = new URL(path, getBaseUrl()).href;
          return {
            from: Env.EMAIL_FROM,
            subject: t(reminder ? 'reminder_subject' : 'request_subject'),
            text: t(reminder ? 'reminder_body' : 'request_body', { link }),
          };
        },
        dispatch: async ({ to, idempotencyKey, email }, canRetry) =>
          email ? await sendEmail({ to, idempotencyKey, ...email }, canRetry) : 'failed',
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

function communicationActions(target: Target): CommunicationActions {
  const pushKey =
    Env.PLANNER_PUSH_CONTACT && Env.PLANNER_PUSH_PRIVATE_KEY && Env.PLANNER_JOB_SECRET
      ? Env.PLANNER_PUSH_PUBLIC_KEY
      : undefined;
  return {
    pushKey,
    scheduler: Boolean(Env.PLANNER_JOB_SECRET),
    locales: routing.locales,
    load: async (teamId) => {
      'use server';
      const current = await resolveAccess(target);
      return current
        ? await privateRead(
            'inbox',
            readCommunications({ ...current, teamId, locale: target.locale }),
          )
        : null;
    },
    save: async (change) => {
      'use server';
      const current = await resolveAccess(target);
      if (!current || (change?.type === 'subscribe' && !pushKey)) {
        return 'unavailable';
      }
      return await writePlanner(changeCommunications, { ...current, change });
    },
  };
}

function inSelection(input: Pick<Mailing, 'plans'>, plans: Mailing['plans']) {
  return (
    Array.isArray(input?.plans) &&
    input.plans.length > 0 &&
    input.plans.length <= selectionLimit &&
    new Set(input.plans.map((row) => row?.id)).size === input.plans.length &&
    input.plans.every((row) =>
      plans.some((allowed) => allowed.id === row?.id && allowed.version === row.version),
    )
  );
}

function automaticAction(
  target: Target,
  plans: Mailing['plans'],
  openingsOnly = false,
): AutomaticAction {
  return async (input) => {
    'use server';
    const current = await resolveAccess(target);
    if (!current || !mayAssign(current.rights)) {
      return 'unavailable';
    }
    const allowed =
      input?.type === 'undo'
        ? Array.isArray(input.planIds) &&
          input.planIds.length <= selectionLimit &&
          input.planIds.every((id) => plans.some((plan) => plan.id === id))
        : inSelection(input, plans);
    if (!allowed) {
      return 'conflict';
    }
    return await writePlanner(automaticSchedule, { ...current, input, openingsOnly });
  };
}

function mailingActions(options: {
  target: Target;
  plans: Mailing['plans'];
  upcomingServicesOnly?: boolean;
}): MailingActions {
  const { target, plans, upcomingServicesOnly } = options;
  return {
    scheduler: Boolean(Env.PLANNER_JOB_SECRET),
    preview: async (input) => {
      'use server';
      const current = await resolveAccess(target);
      if (
        !current ||
        (!current.rights.canSendRequests && !current.rights.canRequestLed) ||
        !inSelection(input, plans)
      ) {
        return null;
      }
      return await privateRead(
        'request preview',
        previewMailing({ ...current, input, upcomingServicesOnly }),
      );
    },
    send: async (input) => {
      'use server';
      const current = await resolveAccess(target);
      if (
        !current ||
        (!current.rights.canSendRequests && !current.rights.canRequestLed) ||
        !inSelection(input, plans)
      ) {
        return 'unavailable';
      }
      return await writePlanner(sendMailing, {
        ...current,
        input,
        locale: target.locale,
        upcomingServicesOnly,
      });
    },
  };
}

export async function getScheduleAccess(
  params: DashboardParams,
  view: { personalPage: number; combined?: boolean } | OpeningsView,
) {
  const { churchName, target, access, user } = await workspace(params);
  const scope = { ...access, userId: target.userId };
  if (!('personalPage' in view)) {
    const openings =
      access.coordinatorId && (await privateRead('openings', readOpenings({ ...scope, view })));
    if (!openings) {
      notFound();
    }
    return { churchName, openings };
  }
  const personal = await privateRead(
    'personal schedule',
    readPersonalSchedule({ ...scope, page: view.personalPage, combined: view.combined }),
  );
  if (!personal) {
    notFound();
  }
  const onSubstitutes: SubstituteAction = async (request) => {
    'use server';
    const current = await resolveAccess(target);
    return (
      current &&
      (await privateRead(
        'substitutes',
        readSubstitutes({ ...current, userId: target.userId, request }),
      ))
    );
  };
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
    communications: await privateRead(
      'inbox',
      readCommunications({ ...scope, locale: target.locale }),
    ),
    communication: communicationActions(target),
    verificationEmail: emailConfigured && !user.emailVerified ? user.email : undefined,
    onChange: scheduleAction(target),
    onCalendar,
    onSubstitutes,
    accountKey: JSON.stringify([target.churchId, target.userId]),
  };
}

export async function getMinistryAccess(params: DashboardParams) {
  const { churchName, access, target } = await workspace(params);
  const directory =
    access.rights.canManageTeams && (await privateRead('team directory', readMinistries(access)));
  if (!directory) {
    notFound();
  }
  const onSave: MinistryAction = async (change) => {
    'use server';
    const current = await resolveAccess(target);
    if (!current?.rights.canManageTeams) {
      return 'unavailable';
    }
    return await writePlanner(changeMinistry, {
      db: current.db,
      churchId: current.churchId,
      userId: target.userId,
      change,
    });
  };
  return { churchName, directory, onSave };
}

export async function getMusicHistory(params: DashboardParams) {
  const { churchName, access, target } = await workspace(params);
  if (!access.rights.canViewHistory || !access.songs) {
    notFound();
  }
  return { churchName, load: historyAction(target) };
}

function liveActions(options: {
  target: Target;
  planId: string;
  audience: LiveAudience;
  monitor?: LiveTime;
}): LiveActions {
  const { target, planId, audience, monitor } = options;
  return {
    load: async (input) => {
      'use server';
      const current = await resolveAccess(target);
      if (!current || (audience === 'backstage' && !current.rights.canViewBackstage)) {
        return null;
      }
      if (monitor && (monitor.serviceId !== input?.serviceId || monitor.start !== input.start)) {
        return null;
      }
      return await privateRead('live display', readLive({ ...current, planId, audience, input }));
    },
    change:
      !monitor && audience === 'backstage'
        ? async (input) => {
            'use server';
            const current = await resolveAccess(target);
            if (
              !current?.rights.canViewBackstage ||
              (input?.command?.type !== 'reply' && !current.rights.canDirect)
            ) {
              return 'unavailable';
            }
            return await privateRead('live update', changeLive({ ...current, planId, input }));
          }
        : undefined,
  };
}

function planLiveActions(options: {
  target: Target;
  snapshot: PlannerSnapshot;
  backstage: boolean;
}) {
  const { active, liveTimes } = options.snapshot;
  return active && liveTimes?.length
    ? liveActions({
        target: options.target,
        planId: active.id,
        audience: options.backstage ? 'backstage' : 'confidence',
      })
    : undefined;
}

const monitorParams = z.object({
  plan: z.uuid(),
  service: z.uuid(),
  start: z
    .string()
    .regex(/^-?\d+$/u)
    .transform(Number)
    .pipe(z.int()),
  display: z.enum(['confidence', 'backstage']),
});

export async function getLiveMonitorAccess(params: DashboardParams, query: unknown) {
  const parsed = monitorParams.safeParse(query);
  if (!parsed.success) {
    notFound();
  }
  const { target, access } = await workspace(params);
  const { plan, service, start, display } = parsed.data;
  if (display === 'backstage' && !access.rights.canViewBackstage) {
    notFound();
  }
  const time = { serviceId: service, start };
  const actions = liveActions({ target, planId: plan, audience: display, monitor: time });
  return { actions, time, display };
}

function completionActions(target: Target, source: PlanSource): CompletionActions {
  return {
    load: async (serviceId) => {
      'use server';
      const current = await resolveAccess(target);
      if (!current?.rights.canReport) {
        return null;
      }
      return await privateRead(
        'completion',
        readCompletion({ ...current, target: source, serviceId }),
      );
    },
    save: async (input) => {
      'use server';
      const current = await resolveAccess(target);
      if (!current?.rights.canReport) {
        return 'unavailable';
      }
      return await writePlanner(saveCompletion, { ...current, target: source, input });
    },
  };
}

function candidateAction(target: Target, draft: PlanSource): CandidateAction {
  return async (request) => {
    'use server';
    const current = await resolveAccess(target);
    if (
      !current ||
      !mayAssign(current.rights) ||
      !current.coordinatorId ||
      request?.id !== draft.id ||
      request.version !== draft.version
    ) {
      return null;
    }
    return await privateRead(
      'candidate lookup',
      readCandidates({
        db: current.db,
        churchId: current.churchId,
        userId: current.coordinatorId,
        request,
      }),
    );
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

function publisherReview(
  snapshot: PlannerSnapshot,
  access: Awaited<ReturnType<typeof workspace>>['access'],
) {
  return access.publisher && (!snapshot.requiresSongsToPublish || access.songs)
    ? publicationReview(snapshot)
    : null;
}

type PlannerRoute = (PlannerView & FilterReference) | 'templates';

async function restorePlanFilters(target: Target, route?: PlannerRoute) {
  if (!route || route === 'templates') {
    return { view: route };
  }
  const { filterId, ...view } = route;
  const filters = await readPlannerFilters(target, filterId);
  if (filters?.search) {
    return { view: { ...view, search: filters.search }, filterId };
  }
  if (filters && view.returnTo) {
    return { view: { ...view, returnTo: { ...view.returnTo, ...filters } }, filterId };
  }
  return { view };
}

function teamActions(options: {
  target: Target;
  source?: PlanSource;
  team: PlannerSnapshot['team'];
  canAssign: boolean;
}) {
  const { team, source, target } = options;
  if (!team || !source || source.source !== 'draft') {
    return {};
  }
  const reviewedWarnings = team.positions
    .filter((entry) => entry.status !== 'open')
    .map(({ id, status, volunteer, overlap, unavailable, preferences }) => ({
      id,
      status,
      volunteer: volunteer && { userId: volunteer.userId },
      overlap,
      unavailable,
      ...(preferences && { preferences }),
    }));
  return {
    reviewedWarnings,
    schedule: scheduleAction(target, {
      id: source.id,
      reviewedWarnings,
      ledPositions: team.positions.filter((entry) => entry.led).map((entry) => entry.id),
    }),
    automatic:
      options.canAssign && !team.withdrawOnly
        ? automaticAction(target, [{ id: source.id, version: source.version }])
        : undefined,
    candidates:
      options.canAssign && !team.withdrawOnly ? candidateAction(target, source) : undefined,
  };
}

function planSource(active: PlannerSnapshot['active'], published: boolean): PlanSource | undefined {
  return (
    active && { id: active.id, version: active.version, source: published ? 'published' : 'draft' }
  );
}

function matchesDraft(source: PlanSource | undefined, edit: Pick<PlanSource, 'id' | 'version'>) {
  return source?.source === 'draft' && source.id === edit?.id && source.version === edit.version;
}

function rescheduleAction(options: {
  target: Target;
  source?: PlanSource;
  rights: ReturnType<typeof plannerRights>;
}): PlannerActions['previewReschedule'] {
  const { target, source, rights } = options;
  if (source?.source !== 'draft' || !rights.canEditDetails || !rights.canViewTeam) {
    return undefined;
  }
  return async (plan) => {
    'use server';
    const current = await resolveAccess(target);
    if (
      !current?.rights.canEditDetails ||
      !current.rights.canViewTeam ||
      !matchesDraft(source, plan)
    ) {
      return 'unavailable';
    }
    return await privateRead('reschedule preview', previewReschedule({ ...current, plan }));
  };
}

function draftAction(target: Target): PlannerActions['draft'] {
  return async (request) => {
    'use server';
    const current = await resolveAccess(target);
    return current?.rights.canCreate
      ? await privateRead('draft options', readDraft({ ...current, request }))
      : null;
  };
}

function creationActions(
  target: Target,
  enabled: boolean,
): Pick<PlannerActions, 'draft' | 'repeat'> {
  if (!enabled) {
    return {};
  }
  return {
    draft: draftAction(target),
    repeat: async (input, fingerprint) => {
      'use server';
      const current = await resolveAccess(target);
      if (!current?.rights.canCreate || input?.type !== 'repeat') {
        return 'unavailable';
      }
      return await writePlanner(planBatch, { ...current, input, fingerprint });
    },
  };
}

function configureAction(target: Target, configured: boolean): PlannerActions['configure'] {
  return configured
    ? async (change) => {
        'use server';
        const current = await resolveAccess(target);
        return current?.admin
          ? await writePlanner(changeSettings, { ...current, change })
          : 'unavailable';
      }
    : undefined;
}

function snapshotAccess(snapshot: PlannerSnapshot, rights: PlannerRights) {
  return {
    configured: Boolean(snapshot.settings),
    scopeKey: JSON.stringify(rights.restriction),
    protectedNoteIds: snapshot.extraNotes
      ?.filter((note) => note.audience !== 'everyone')
      .map((note) => note.id),
  };
}

async function verifySnapshot(
  current: NonNullable<Awaited<ReturnType<typeof resolveAccess>>>,
  options: {
    original: ReturnType<typeof snapshotAccess>;
    source?: PlanSource;
    reviewedWarnings?: ReviewedPosition[];
    serviceTypeVersion?: number;
  },
) {
  const { original, source, reviewedWarnings, serviceTypeVersion } = options;
  if (
    original.scopeKey !== JSON.stringify(current.rights.restriction) ||
    (original.configured && !current.admin)
  ) {
    return null;
  }
  if (!source) {
    return { music: Boolean(current.songs), changed: false };
  }
  const status = await planStatus({
    ...current,
    target: source,
    reviewedWarnings,
    serviceTypeVersion,
  });
  if (!status || !original.protectedNoteIds?.length) {
    return status;
  }
  const published = source.source === 'published';
  const updated = await privateRead(
    'note access',
    readPlanner({ ...current, view: { tab: 'upcoming', page: 0, published, plan: source.id } }),
  );
  if (updated?.active?.id !== source.id) {
    return null;
  }
  const visible = new Set(updated.extraNotes?.map((note) => note.id));
  const hiddenNoteIds = original.protectedNoteIds.filter((id) => !visible.has(id));
  // Team membership can change without a new plan version. Block stale prints as well.
  return hiddenNoteIds.length ? { ...status, changed: true, hiddenNoteIds } : status;
}

export async function getPlannerAccess(params: DashboardParams, route?: PlannerRoute) {
  const { churchName, target, access } = await workspace(params);
  const { view, filterId } = await restorePlanFilters(target, route);
  const snapshot = await privateRead('plan lookup', readPlanner({ ...access, view }));
  if (!snapshot) {
    notFound();
  }
  const { rights } = access;
  const selected = workspaceView(view, snapshot);
  const published = !rights.canViewDrafts || Boolean(selected?.published);
  const { active } = snapshot;
  const source = planSource(active, published);
  const { reviewedWarnings, candidates, schedule, automatic } = teamActions({
    target,
    source,
    team: rights.canViewTeam ? snapshot.team : undefined,
    canAssign: mayAssign(rights),
  });
  const coordinator = showsStaffing(snapshot);
  const editingOrder = source?.source === 'draft' && rights.canEditOrder;
  const assigning = mayAssign(rights) && Boolean(snapshot.team);
  const reporting = rights.canReport && Boolean(snapshot.completions?.length);
  const review = publisherReview(snapshot, access);
  const templates = view === 'templates';
  const creating = !published && rights.canCreate;
  const media = libraryActions(target, published, rights);
  const { mediaGrant, serviceTypeVersion } = mediaReview({ media, published, snapshot });
  const original = snapshotAccess(snapshot, rights);
  const actions: PlannerActions = {
    configure: configureAction(target, original.configured),
    media,
    ...creationActions(target, creating),
    live: planLiveActions({ target, snapshot, backstage: rights.canViewBackstage }),
    previewReschedule: rescheduleAction({ target, source, rights }),
    automatic,
    mailing:
      source && schedule && (rights.canSendRequests || rights.canRequestLed)
        ? mailingActions({ target, plans: [{ id: source.id, version: source.version }] })
        : undefined,
    candidates,
    schedule,
    completion: reporting && source ? completionActions(target, source) : undefined,
    music: musicActions({
      target,
      plan: source,
      hasLibrary: Boolean(access.songs),
      hasHistory: rights.canViewHistory,
      active,
    }),
    change: async (change) => {
      'use server';
      const current = await resolveAccess(target);
      if (published || !current || !canChangePlan(current.rights, change)) {
        return 'unavailable';
      }
      if (change?.type === 'plan' && change.review && !matchesDraft(source, change.plan)) {
        return 'conflict';
      }
      if (change?.type === 'publish' && !matchesReview(review, change)) {
        return 'conflict';
      }
      return await writePlanner(changePlanner, { ...current, change, locale: target.locale });
    },
    verify: async () => {
      'use server';
      const current = await resolveAccess(target);
      if (
        !current ||
        (!published && !current.rights.canViewDrafts) ||
        (mediaGrant && !current.rights[mediaGrant]) ||
        (templates && !current.rights.canViewTemplates) ||
        (creating && !current.rights.canCreate) ||
        (coordinator && !current.coordinatorId) ||
        (editingOrder && !current.rights.canEditOrder) ||
        (assigning && !mayAssign(current.rights)) ||
        (reporting && !current.rights.canReport)
      ) {
        return null;
      }
      return await verifySnapshot(current, {
        original,
        source,
        reviewedWarnings,
        serviceTypeVersion,
      });
    },
  };
  return {
    actions,
    filterId,
    saveFilters: filterAction(target),
    rights,
    view: selected,
    snapshot,
    churchName,
    workspaceKey: `${target.userId}.${target.churchId}.${active?.id ?? ''}.${published ? 'published' : 'draft'}`,
  };
}

export async function getOverviewAccess(
  params: DashboardParams,
  route: OverviewView & FilterReference,
) {
  const { churchName, target, access } = await workspace(params);
  const { filterId, ...periodView } = route;
  const filters = await readPlannerFilters(target, filterId);
  const filtered = filters && !filters.search;
  const view = filtered ? { ...periodView, ...filters } : periodView;
  const overview = await privateRead('overview', readOverview({ ...access, view }));
  if (!overview) {
    notFound();
  }
  const { period } = overview;
  const mailing = access.rights.canSendRequests || access.rights.canRequestLed;
  const eligible = selectablePlans(overview, view).map(planTarget);
  const onPreset: PresetAction = async (input) => {
    'use server';
    const current = await resolveAccess(target);
    return current ? await writePlanner(changePreset, { ...current, input }) : 'unavailable';
  };
  const actions: OverviewActions = {
    matrix:
      mayAssign(access.rights) && overview.team
        ? async (input, approval) => {
            'use server';
            const current = await resolveAccess(target);
            if (!current || !mayAssign(current.rights)) {
              return 'unavailable';
            }
            if (!inSelection(input, eligible)) {
              return 'conflict';
            }
            return await writePlanner(staffMatrix, { ...current, input, approval });
          }
        : undefined,
    draft: access.rights.canCreate ? draftAction(target) : undefined,
    create: access.rights.canCreate
      ? async (change) => {
          'use server';
          const current = await resolveAccess(target);
          if (!current?.rights.canCreate || change?.type !== 'plan' || change.plan?.version !== 0) {
            return 'unavailable';
          }
          return await writePlanner(changePlanner, { ...current, change });
        }
      : undefined,
    automatic:
      mayAssign(access.rights) && overview.team
        ? automaticAction(target, eligible, true)
        : undefined,
    mailing: mailing
      ? mailingActions({ target, plans: eligible, upcomingServicesOnly: true })
      : undefined,
    sources: async (plans) => {
      'use server';
      const current = await resolveAccess(target);
      return current?.rights.canEditOrder && inSelection({ plans }, eligible)
        ? await readCopySources({ ...current, period, ids: plans.map((plan) => plan.id) })
        : null;
    },
    choices: async (source) => {
      'use server';
      const current = await resolveAccess(target);
      return current?.rights.canEditOrder && inSelection({ plans: [source] }, eligible)
        ? await readCopyChoices({ ...current, period, source })
        : null;
    },
    batch: async (input, fingerprint) => {
      'use server';
      const current = await resolveAccess(target);
      if (
        !current ||
        (input?.type === 'rotate' ? !mayAssign(current.rights) : !current.rights.canCreate)
      ) {
        return 'unavailable';
      }
      if (
        input?.type === 'rotate' &&
        (input.from !== period.from || input.to !== period.to || !inSelection(input, eligible))
      ) {
        return 'conflict';
      }
      return await writePlanner(planBatch, {
        ...current,
        input,
        fingerprint,
        upcomingServicesOnly: true,
      });
    },
    copy: async (input) => {
      'use server';
      const current = await resolveAccess(target);
      if (!current?.rights.canEditOrder) {
        return 'unavailable';
      }
      if (!inSelection({ plans: [input?.source, input?.destination] }, eligible)) {
        return 'conflict';
      }
      return await writePlanner(copyItems, { ...current, input });
    },
  };
  return {
    churchName,
    overview,
    onPreset,
    view,
    filterId: filtered ? filterId : undefined,
    saveFilters: filterAction(target),
    rights: access.rights,
    actions:
      mailing || access.rights.canCreate || access.rights.canEditOrder || mayAssign(access.rights)
        ? actions
        : undefined,
    workspaceKey: JSON.stringify([
      target.userId,
      target.churchId,
      // The default range advances at church midnight without a navigation.
      view.from,
      view.to,
      view.serviceTypeId,
      overview.compare,
      access.rights.canViewDrafts,
      access.rights.canEditOrder,
      access.rights.canCreate,
      mayAssign(access.rights),
      Boolean(overview.team),
    ]),
  };
}

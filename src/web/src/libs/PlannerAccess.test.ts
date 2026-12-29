import { captureException, captureRequestError } from '@sentry/nextjs';
import type { OrderItem, Plan, PlannerSnapshot, Rotation } from '@sundae/app-planner/contracts';
import { plannerApp } from '@sundae/app-planner/definition';
import {
  changeMinistry,
  searchMedia,
  changeMedia,
  previewMailing,
  previewReschedule,
  sendMailing,
  readCommunications,
  changeCommunications,
  readMinistries,
  changePlanner,
  changeLive,
  readLive,
  changeSchedule,
  copyItems,
  automaticSchedule,
  staffMatrix,
  planBatch,
  planStatus,
  readCandidates,
  readSubstitutes,
  readCompletion,
  readOpenings,
  readOverview,
  readCopyChoices,
  readCopySources,
  readPersonalSchedule,
  readPlanner,
  readPlannerRevision,
  readDraft,
  readPlannerMusic,
  recallKey,
  saveCompletion,
} from '@sundae/app-planner/queries';
import { songsApp } from '@sundae/app-songs/definition';
import { lookupSong } from '@sundae/app-songs/queries';
import type { PermissionSet } from '@sundae/libs/registry';
import { DrizzleQueryError } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/planner/live/route';
import { getBaseUrl } from '@/utils/Helpers';
import { appRuntime } from './AppRuntime';
import { getSession } from './Auth';
import { getChurchSettings } from './ChurchApps';
import { getDashboardSession, getWorkspace } from './DashboardContext';
import {
  getMinistryAccess,
  getOverviewAccess,
  getPlannerAccess,
  getLiveMonitorAccess,
  getScheduleAccess,
  getSongPlanActions,
} from './PlannerAccess';
import { plannerLiveActions } from './PlannerLive';
import {
  overviewLinks,
  overviewPath,
  overviewView,
  plannerPath,
  plannerView,
} from './PlannerNavigation';
import { getOrganizations } from './WorkspaceSelection';

vi.mock(import('@sundae/config'), () => ({
  sundaeConfig: {
    name: 'Sundae',
    i18n: { locales: ['en', 'fr'], defaultLocale: 'en' },
    settings: { allowSignup: true, apps: ['planner', 'songs'] },
  },
}));
vi.mock(import('./Auth'), async (original) => ({
  ...(await original()),
  getSession: vi.fn<typeof getSession>(),
}));
vi.mock(import('./DashboardContext'), () => ({
  getDashboardSession: vi.fn<typeof getDashboardSession>(),
  getWorkspace: vi.fn<typeof getWorkspace>(),
}));
vi.mock(import('./ChurchApps'), () => ({ getChurchSettings: vi.fn<typeof getChurchSettings>() }));
vi.mock(import('./WorkspaceSelection'), () => ({
  getOrganizations: vi.fn<typeof getOrganizations>(),
}));
vi.mock(import('@sundae/app-planner/queries'));
vi.mock(import('@sundae/app-songs/queries'));
vi.mock(import('next/cache'), () => ({ revalidatePath: vi.fn<typeof revalidatePath>() }));
vi.mock(import('next/headers'), () => ({ cookies: vi.fn<typeof cookies>() }));
vi.mock(import('@sentry/nextjs'), () => ({
  captureException: vi.fn<typeof captureException>(),
  captureRequestError: vi.fn<typeof captureRequestError>(),
}));

const partial = { partial: true, deep: true } as const;
const params = { locale: 'en', organizationSlug: 'acme', churchSlug: 'north' };
const organization = { id: 'org', slug: params.organizationSlug, name: 'Acme' };
const church = { id: 'north', slug: params.churchSlug, name: 'North', organizationId: 'org' };
const reader = { 'planner.plans': ['read'] } as const;
const editor = {
  ...reader,
  'planner.order': ['write'],
  'planner.creation': ['write'],
} as const;
const teamReader = { ...reader, 'planner.scheduling': ['read'] } as const;
const coordinator = {
  ...editor,
  'planner.scheduling': ['read', 'write'],
} as const;
const reporter = { ...reader, 'planner.reports': ['write'] } as const;
const list = { tab: 'upcoming', page: 1, search: 'Water', day: '2027-05-09' } as const;
const summary = {
  id: crypto.randomUUID(),
  serviceTypeId: crypto.randomUUID(),
  date: list.day,
  title: 'Water',
  theme: '',
  cancelled: false,
};
const base: PlannerSnapshot = { types: [], plans: [], timezone: 'UTC', hasNext: false };
const active: Plan = {
  ...summary,
  archived: false,
  timezone: base.timezone,
  venue: '',
  scripture: '',
  notes: '',
  version: 3,
  times: [],
  starts: {},
  order: { targetMinutes: null, items: [] },
};
const positionId = crypto.randomUUID();
const teams = { ...list, plan: active.id, panel: 'teams', positionId } as const;
const team = { positions: [] };
const planView = { ...list, plan: active.id };
const period = { from: list.day, to: '2027-05-30', serviceTypeId: summary.serviceTypeId };
const source = { id: active.id, version: active.version };
const copy = {
  source,
  destination: { id: crypto.randomUUID(), version: 1 },
  items: [crypto.randomUUID()],
};

const overview = {
  period,
  compare: false,
  types: [],
  plans: [source, copy.destination].map(({ id, version }) => ({
    ...summary,
    id,
    service: 'Sunday',
    services: [],
    selection: { version },
  })),
  columns: [],
};
const rotation: Rotation = {
  ...period,
  type: 'rotate',
  plans: [source],
  name: 'Sound',
  time: null,
  every: 1,
  users: ['sam'],
};

function grant(permissions: PermissionSet) {
  vi.mocked(getChurchSettings, partial).mockResolvedValue({
    church,
    apps: [plannerApp, songsApp],
    permissions,
  });
}

function openWorkspace() {
  vi.clearAllMocks();
  const session = {
    user: { id: 'planner', name: 'Sam' },
    session: { id: 'login', expiresAt: new Date(Date.now() + 60_000) },
  };
  vi.mocked(getSession, partial).mockResolvedValue(session);
  vi.mocked(getDashboardSession, partial).mockResolvedValue(session);
  vi.mocked(getWorkspace, partial).mockResolvedValue({ church });
  vi.mocked(getOrganizations).mockResolvedValue([organization]);
  grant(coordinator);
  vi.mocked(readPlannerRevision).mockResolvedValue('before');
  vi.mocked(readPlanner).mockResolvedValue(base);
  vi.mocked(planStatus).mockResolvedValue({ music: false, changed: false });
}

describe('Live access', () => {
  const { origin } = new URL(getBaseUrl());
  const poll = { serviceId: crypto.randomUUID(), start: 1000, device: crypto.randomUUID() };
  const start = { ...poll, token: '1', command: { type: 'start' } } as const;
  const { signal } = new AbortController();
  const sample = { now: 1000, stamp: 'current' };

  beforeEach(() => {
    openWorkspace();
    grant({ ...reader, 'planner.live': ['read', 'write'] });
    vi.mocked(readPlanner).mockResolvedValue({
      ...base,
      active,
      liveTimes: [{ ...poll, label: '', timezone: 'UTC' }],
    });
    vi.mocked(readLive).mockResolvedValue(sample);
    vi.mocked(changeLive).mockResolvedValue('ok');
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async (url, init) => {
        const request = new Request(typeof url === 'string' ? new URL(url, origin) : url, init);
        request.headers.set('origin', origin);
        return await POST(request);
      }),
    );
  });

  afterEach(() => vi.unstubAllGlobals());

  async function monitorAccess(display: string) {
    return await getLiveMonitorAccess(params, {
      plan: active.id,
      display,
      service: poll.serviceId,
      start: String(poll.start),
    });
  }

  it.each(['confidence', 'backstage'])(
    'binds the %s monitor to one service start',
    async (display) => {
      const monitor = await monitorAccess(display);
      const actions = plannerLiveActions(monitor.live);

      await expect(actions.load(poll, signal)).resolves.toStrictEqual(sample);
      await expect(actions.load({ ...poll, start: 2000 }, signal)).resolves.toBeNull();
      await expect(
        actions.load({ ...poll, serviceId: crypto.randomUUID() }, signal),
      ).resolves.toBeNull();
      expect(readLive).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          audience: display,
          input: poll,
          churchId: church.id,
          planId: active.id,
        }),
      );
    },
  );

  it.each(['confidence', 'backstage'])(
    'rejects director commands from the %s monitor',
    async (display) => {
      const monitor = await monitorAccess(display);

      expect(plannerLiveActions(monitor.live).change).toBeUndefined();

      const forged = plannerLiveActions({ ...monitor.live, commands: true });

      await expect(forged.change?.(start, signal)).resolves.toBe('unavailable');
      expect(changeLive).not.toHaveBeenCalled();
    },
  );

  it('rechecks director and backstage grants on each request', async () => {
    const { live } = await getPlannerAccess(params, planView);

    expect.assert(live);

    const actions = plannerLiveActions(live);
    grant({ ...reader, 'planner.live': ['read'] });

    await expect(actions.change?.(start, signal)).resolves.toBe('unavailable');
    expect(changeLive).not.toHaveBeenCalled();

    const reply = { ...start, command: { type: 'reply', text: 'Ready' } } as const;

    await expect(actions.change?.(reply, signal)).resolves.toBe('ok');

    grant(reader);

    await expect(actions.load(poll, signal)).resolves.toBeNull();
    expect(readLive).not.toHaveBeenCalled();
  });

  it('denies access to the confidence display after an account switch', async () => {
    grant(reader);
    const viewer = await getPlannerAccess(params, planView);

    expect.assert(viewer.live);

    const confidence = plannerLiveActions(viewer.live);

    expect(confidence.change).toBeUndefined();

    vi.mocked(getSession, partial).mockResolvedValue({ user: { id: 'guest' } });

    await expect(confidence.load(poll, signal)).resolves.toBeNull();
    expect(readLive).not.toHaveBeenCalled();
  });

  it('sends a command and a fresh poll while the previous fetch is still stalled', async () => {
    const { live } = await getPlannerAccess(params, planView);

    expect.assert(live);

    const actions = plannerLiveActions(live);
    const stalled = Promise.withResolvers<Response>();
    vi.mocked(fetch).mockReturnValueOnce(stalled.promise);
    const controller = new AbortController();
    const first = actions.load(poll, controller.signal);

    await expect(actions.change?.(start, signal)).resolves.toBe('ok');
    await expect(actions.load(poll, signal)).resolves.toStrictEqual(sample);
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(fetch).toHaveBeenNthCalledWith(
      1,
      '/api/planner/live',
      expect.objectContaining({ signal: controller.signal, method: 'POST' }),
    );
    expect(changeLive).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ input: start, churchId: church.id, planId: active.id }),
    );

    controller.abort();
    stalled.resolve(Response.json(null));
    await first;
  });

  it('rejects cross-origin commands before loading the board', async () => {
    const { live } = await getPlannerAccess(params, planView);

    expect.assert(live);

    const response = await POST(
      new Request(new URL('/api/planner/live', origin), {
        method: 'POST',
        headers: { origin: 'https://other.example' },
        body: JSON.stringify({ ticket: live.ticket, input: start }),
      }),
    );

    expect(response.status).toBe(404);
    expect(response.headers.get('cache-control')).toContain('no-store');
    expect(changeLive).not.toHaveBeenCalled();
  });

  it('rejects stale church bindings without running a query', async () => {
    const { live } = await getPlannerAccess(params, planView);

    expect.assert(live);

    vi.mocked(getChurchSettings, partial).mockResolvedValue({
      church: { ...church, id: 'replacement' },
      apps: [plannerApp],
      permissions: { ...reader, 'planner.live': ['read', 'write'] },
    });
    const actions = plannerLiveActions(live);

    await expect(actions.load(poll, signal)).resolves.toBeNull();
    await expect(actions.change?.(start, signal)).resolves.toBe('unavailable');
    expect(readLive).not.toHaveBeenCalled();
    expect(changeLive).not.toHaveBeenCalled();
  });
});

describe(getPlannerAccess, () => {
  beforeEach(openWorkspace);

  it('watches the selected plan from before the initial read and reports only a change flag', async () => {
    grant(reader);
    vi.mocked(readPlanner).mockResolvedValue({ ...base, active });
    const { hasChanges } = await getPlannerAccess(params, planView);

    expect(readPlannerRevision).toHaveBeenCalledBefore(vi.mocked(readPlanner));
    await expect(hasChanges?.()).resolves.toBeFalsy();

    vi.mocked(readPlannerRevision).mockResolvedValueOnce('after');

    await expect(hasChanges?.()).resolves.toBeTruthy();
    expect(readPlannerRevision).toHaveBeenLastCalledWith(
      expect.objectContaining({ churchId: church.id, userId: 'planner', planId: active.id }),
    );
  });

  it('stops reading revisions after the original account loses access', async () => {
    const { hasChanges } = await getPlannerAccess(params, list);
    grant({});

    await expect(hasChanges?.()).resolves.toBeTruthy();
    expect(readPlannerRevision).toHaveBeenCalledOnce();
  });

  it('watches additions across Services and Compare weeks without binding a plan', async () => {
    grant(reader);
    vi.mocked(readOverview).mockResolvedValue(overview);
    const services = await getPlannerAccess(params, list);
    const comparison = await getOverviewAccess(params, period);
    vi.mocked(readPlannerRevision).mockResolvedValue('after');

    await expect(services.hasChanges?.()).resolves.toBeTruthy();
    await expect(comparison.hasChanges()).resolves.toBeTruthy();
    expect(
      vi.mocked(readPlannerRevision).mock.calls.every(([scope]) => !scope.planId),
    ).toBeTruthy();
  });

  it('offers media management on the shared plan only with the media grant', async () => {
    vi.mocked(readPlanner).mockResolvedValue({ ...base, active });
    grant(reader);
    const viewer = await getPlannerAccess(params, planView);

    expect(viewer.actions.media).toBeUndefined();

    grant({ ...reader, 'planner.media': ['write'] });
    const manager = await getPlannerAccess(params, planView);

    expect(manager.actions.media).toBeDefined();
    expect(manager.workspaceKey).toBe(viewer.workspaceKey);
  });

  it('binds library actions to the church and rechecks access after revocation', async () => {
    grant({ ...reader, 'planner.media': ['write'] });
    const { actions } = await getPlannerAccess(params, list);
    const input = { query: 'Guide', page: 0 };
    await actions.media?.search(input);

    expect(searchMedia).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ churchId: church.id, userId: 'planner', input }),
    );

    grant(reader);

    await expect(actions.media?.search(input)).resolves.toBeNull();
    await expect(
      actions.media?.change({ type: 'delete', fileId: crypto.randomUUID() }),
    ).resolves.toBe('unavailable');
    expect(changeMedia).not.toHaveBeenCalled();
    await expect(actions.verify()).resolves.toBeNull();
  });

  it('rechecks plan creation access from Services and Compare weeks', async () => {
    vi.mocked(readOverview).mockResolvedValue(overview);
    const { actions } = await getPlannerAccess(params, list);
    const comparison = await getOverviewAccess(params, period);
    const request = { serviceTypeId: active.serviceTypeId };
    await actions.draft?.(request);
    grant(reader);

    await expect(actions.draft?.(request)).resolves.toBeNull();
    await expect(comparison.actions?.draft?.(request)).resolves.toBeNull();
    expect(readDraft).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ churchId: church.id, request }),
    );
    await expect(
      actions.repeat?.({
        type: 'repeat',
        ...request,
        first: list.day,
        end: { count: 2 },
        weeks: 1,
        season: '',
        series: '',
      }),
    ).resolves.toBe('unavailable');
    expect(planBatch).not.toHaveBeenCalled();
  });

  it('omits plan creation actions for readers', async () => {
    grant(reader);
    const { actions } = await getPlannerAccess(params, planView);

    expect(actions.draft).toBeUndefined();
    expect(actions.repeat).toBeUndefined();
  });

  it('restricts rescheduling to the selected plan and current account', async () => {
    grant({ ...coordinator, 'planner.plans': ['read', 'write'], 'planner.requests': ['write'] });
    vi.mocked(readPlanner).mockResolvedValue({ ...base, active, team });
    const { actions } = await getPlannerAccess(params, teams);

    await expect(actions.previewReschedule?.({ ...active, version: 4 })).resolves.toBe(
      'unavailable',
    );

    vi.mocked(getSession, partial).mockResolvedValueOnce({ user: { id: 'other' } });

    await expect(actions.previewReschedule?.(active)).resolves.toBe('unavailable');
    expect(previewReschedule).not.toHaveBeenCalled();
  });

  it('previews schedule changes without revalidating the plan', async () => {
    grant({ ...coordinator, 'planner.plans': ['read', 'write'], 'planner.requests': ['write'] });
    vi.mocked(readPlanner).mockResolvedValue({ ...base, active, team });
    const { actions } = await getPlannerAccess(params, teams);
    vi.mocked(previewReschedule).mockResolvedValueOnce('conflict');

    await expect(actions.previewReschedule?.(active)).resolves.toBe('conflict');
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('binds automatic scheduling to the selected plan', async () => {
    vi.mocked(readPlanner).mockResolvedValue({ ...base, active, team });
    const { actions } = await getPlannerAccess(params, teams);
    const review = { type: 'review' as const, plans: [source], choices: [] };
    const undo = { type: 'undo' as const, planIds: [source.id], runId: crypto.randomUUID() };

    await expect(actions.automatic?.({ ...review, plans: [copy.destination] })).resolves.toBe(
      'conflict',
    );
    await expect(actions.automatic?.({ ...undo, planIds: [copy.destination.id] })).resolves.toBe(
      'conflict',
    );
    expect(automaticSchedule).not.toHaveBeenCalled();
  });

  it('revalidates only a saved proposal and rechecks assignment rights on undo', async () => {
    vi.mocked(readPlanner).mockResolvedValue({ ...base, active, team });
    const { actions } = await getPlannerAccess(params, teams);
    const review = { type: 'review' as const, plans: [source], choices: [] };
    const undo = { type: 'undo' as const, planIds: [source.id], runId: crypto.randomUUID() };
    vi.mocked(automaticSchedule).mockResolvedValueOnce({ fingerprint: 'review', seats: [] });

    await expect(actions.automatic?.(review)).resolves.toStrictEqual({
      fingerprint: 'review',
      seats: [],
    });
    expect(revalidatePath).not.toHaveBeenCalled();

    vi.mocked(automaticSchedule).mockResolvedValueOnce({
      runId: undo.runId,
      planIds: undo.planIds,
    });
    await actions.automatic?.({ ...review, type: 'apply', fingerprint: 'review' });

    expect(revalidatePath).toHaveBeenCalledOnce();

    grant(teamReader);

    await expect(actions.automatic?.(undo)).resolves.toBe('unavailable');

    const current = await getPlannerAccess(params, teams);

    expect(current.actions.automatic).toBeUndefined();
  });

  const assign = { ...source, type: 'assign', positionId, userId: 'sam' } as const;
  const message = { ...source, type: 'request', positionId } as const;
  const order = { ...source, type: 'order', order: active.order } as const;
  const library = { 'songs.library': ['read'] } as const;
  const target = {
    ...params,
    userId: 'planner',
    churchId: church.id,
    organizationId: church.organizationId,
  };

  it('rechecks team management on every directory submission', async () => {
    grant({ ...teamReader, 'planner.teams': ['write'] });
    vi.mocked(readMinistries).mockResolvedValue({ teams: [], types: [], people: [] });
    const { onSave } = await getMinistryAccess(params);
    const change = {
      type: 'team' as const,
      id: crypto.randomUUID(),
      name: 'Production',
      version: 0,
      serviceTypeIds: [],
    };
    vi.mocked(changeMinistry).mockResolvedValue('ok');

    await expect(onSave(change)).resolves.toBe('ok');

    grant(coordinator);

    await expect(onSave(change)).resolves.toBe('unavailable');
    expect(changeMinistry).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ change, churchId: church.id, userId: 'planner' }),
    );
  });

  it.each([
    { grantKey: 'planner.teamAssignments', allowed: assign, denied: message },
    { grantKey: 'planner.teamRequests', allowed: message, denied: assign },
  ])('limits $grantKey to the led positions on the page', async ({ grantKey, allowed, denied }) => {
    grant({ ...teamReader, [grantKey]: ['write'] });
    const position = {
      id: positionId,
      led: true,
      name: 'Sound',
      serviceId: null,
      status: 'open',
      overlap: false,
      unavailable: false,
    } as const;
    vi.mocked(readPlanner).mockResolvedValue({ ...base, active, team: { positions: [position] } });
    vi.mocked(changeSchedule).mockResolvedValue('ok');
    const { actions } = await getPlannerAccess(params, teams);

    await expect(actions.schedule?.(allowed)).resolves.toBe('ok');
    await expect(actions.schedule?.({ ...allowed, positionId: crypto.randomUUID() })).resolves.toBe(
      'unavailable',
    );
    await expect(actions.schedule?.(denied)).resolves.toBe('unavailable');
    expect(changeSchedule).toHaveBeenCalledOnce();
  });

  it('keeps team readers out of assignment and messaging actions', async () => {
    grant(teamReader);
    vi.mocked(readPlanner).mockResolvedValue({ ...base, active, team });
    const { actions } = await getPlannerAccess(params, teams);

    expect(actions.candidates).toBeUndefined();
    await expect(actions.schedule?.(assign)).resolves.toBe('unavailable');
    await expect(actions.schedule?.(message)).resolves.toBe('unavailable');
    expect(changeSchedule).not.toHaveBeenCalled();
  });

  it('binds mailing actions to the rendered version and rechecks the request grant', async () => {
    grant({ ...teamReader, 'planner.teamRequests': ['write'] });
    vi.mocked(readPlanner).mockResolvedValue({ ...base, active, team });
    const { actions } = await getPlannerAccess(params, teams);
    const input = { plans: [source], audience: 'request' as const };
    const payload = { ...input, nonce: crypto.randomUUID(), fingerprint: 'reviewed', body: '' };

    await expect(
      actions.mailing?.preview({ ...input, plans: [{ ...source, version: 4 }] }),
    ).resolves.toBeNull();
    expect(previewMailing).not.toHaveBeenCalled();

    await actions.mailing?.preview(input);

    expect(previewMailing).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ churchId: church.id, userId: 'planner', input }),
    );

    grant(teamReader);

    await expect(actions.mailing?.send(payload)).resolves.toBe('unavailable');
    expect(sendMailing).not.toHaveBeenCalled();
  });

  it('uses the deployment language for request defaults across coordinator locales', async () => {
    grant({ ...teamReader, 'planner.requests': ['write'] });
    vi.mocked(readPlanner).mockResolvedValue({ ...base, active, team });
    vi.mocked(changeSchedule).mockResolvedValueOnce('ok');
    vi.mocked(sendMailing).mockResolvedValueOnce('ok');
    const { actions } = await getPlannerAccess({ ...params, locale: 'fr' }, teams);

    await expect(actions.schedule?.(message)).resolves.toBe('ok');

    const payload = {
      plans: [source],
      audience: 'request' as const,
      nonce: crypto.randomUUID(),
      fingerprint: 'reviewed',
      body: '',
    };

    await expect(actions.mailing?.send(payload)).resolves.toBe('ok');
    expect(changeSchedule).toHaveBeenCalledWith(expect.objectContaining({ locale: 'en' }));
    expect(sendMailing).toHaveBeenCalledWith(expect.objectContaining({ locale: 'en' }));
  });

  it('permits requests independently of assignment and order editing until revoked', async () => {
    grant({ ...teamReader, 'planner.requests': ['write'] });
    vi.mocked(readPlanner).mockResolvedValue({ ...base, active, team });
    const { actions } = await getPlannerAccess(params, teams);
    vi.mocked(changeSchedule).mockResolvedValueOnce('ok');

    await expect(actions.schedule?.(message)).resolves.toBe('ok');
    await expect(actions.schedule?.(assign)).resolves.toBe('unavailable');
    await expect(actions.change(order)).resolves.toBe('unavailable');

    grant(coordinator);

    await expect(actions.schedule?.(message)).resolves.toBe('unavailable');
    expect(changeSchedule).toHaveBeenCalledOnce();
  });

  it('permits order editing independently of plan details and shared templates', async () => {
    grant({ ...reader, 'planner.order': ['write'] });
    vi.mocked(readPlanner).mockResolvedValue({ ...base, active });
    const { actions } = await getPlannerAccess(params, planView);
    vi.mocked(changePlanner).mockResolvedValueOnce('ok');

    await expect(actions.change(order)).resolves.toBe('ok');
    await expect(actions.change({ type: 'plan', plan: active })).resolves.toBe('unavailable');
    await expect(actions.change({ ...source, type: 'saveTemplate', name: 'Sunday' })).resolves.toBe(
      'unavailable',
    );

    grant(reader);

    await expect(actions.verify()).resolves.toBeNull();
    await expect(actions.change(order)).resolves.toBe('unavailable');
  });

  it('removes multi-week editing after a downgrade to read-only access', async () => {
    grant(editor);
    vi.mocked(readOverview).mockResolvedValue(overview);
    const multi = await getOverviewAccess(params, period);
    grant(reader);
    const refreshed = await getOverviewAccess(params, period);

    expect(refreshed.actions).toBeUndefined();
    await expect(multi.actions?.copy(copy)).resolves.toBe('unavailable');
    await expect(multi.actions?.sources([source])).resolves.toBeNull();
    expect(copyItems).not.toHaveBeenCalled();
  });

  it('removes Add to plan in Songs without exposing music history', async () => {
    grant({ ...reader, ...library, 'planner.order': ['write'] });
    const songs = await getSongPlanActions(target);

    expect(songs?.add).toBeDefined();
    expect(songs?.history).toBeUndefined();

    grant({ ...reader, ...library });

    await expect(songs?.add?.plans()).resolves.toBeNull();
    await expect(
      songs?.add?.append({
        ...source,
        type: 'appendSong',
        revisionId: crypto.randomUUID(),
        key: 'G',
      }),
    ).resolves.toBe('unavailable');
    expect(changePlanner).not.toHaveBeenCalled();
  });

  it('offers history in Songs without exposing order editing', async () => {
    grant({ ...reader, ...library, 'planner.history': ['read'] });
    const history = await getSongPlanActions(target);

    expect(history?.add).toBeUndefined();
    expect(history?.history).toBeDefined();

    grant({ ...reader, ...library });

    await expect(history?.history?.({ page: 0, filter: 'all', search: '' })).resolves.toBeNull();
  });

  it('revokes a filtered index with only coverage when an editor loses scheduling', async () => {
    const coverage = { required: 9, accepted: 8 };
    vi.mocked(readPlanner).mockResolvedValue({
      ...base,
      plans: [{ ...summary, venue: 'Main hall', services: ['09:00'], coverage }],
    });
    const { actions, view } = await getPlannerAccess(params, list);

    expect(view).toStrictEqual(list);
    expect(actions.schedule).toBeUndefined();
    expect(actions.candidates).toBeUndefined();
    await expect(actions.verify()).resolves.toStrictEqual({ changed: false, music: false });

    grant(editor);

    await expect(actions.verify()).resolves.toBeNull();
  });

  it('hides the full roster when a team reader becomes a delegated leader', async () => {
    grant(teamReader);
    vi.mocked(readPlanner).mockResolvedValue({ ...base, active, team });
    const { actions } = await getPlannerAccess(params, teams);
    grant({ ...teamReader, 'planner.teamAssignments': ['write'] });

    await expect(actions.verify()).resolves.toBeNull();
  });

  it('keeps a calendar after scheduling loss and revokes it on edit loss', async () => {
    const calendar = { month: '2027-05', day: list.day, markers: [list.day], agenda: [] };
    vi.mocked(readPlanner).mockResolvedValue({ ...base, calendar });
    const { actions } = await getPlannerAccess(params, list);
    grant(editor);

    await expect(actions.verify()).resolves.toStrictEqual({ changed: false, music: false });

    grant(reader);

    await expect(actions.verify()).resolves.toBeNull();

    const change = { type: 'cancel', id: active.id, version: 3, cancelled: true } as const;

    await expect(actions.change(change)).resolves.toBe('unavailable');
    expect(changePlanner).not.toHaveBeenCalled();
  });

  it('binds candidate reads to the displayed plan and rechecks the coordinator', async () => {
    vi.mocked(readPlanner).mockResolvedValue({ ...base, active, team });
    vi.mocked(readCandidates).mockResolvedValue([]);
    const { actions } = await getPlannerAccess(params, teams);
    const request = { id: active.id, version: active.version, positionId };

    await expect(actions.candidates?.(request)).resolves.toStrictEqual([]);

    const other = { ...request, id: crypto.randomUUID() };

    await expect(actions.candidates?.(other)).resolves.toBeNull();
    await expect(actions.candidates?.({ ...request, version: 4 })).resolves.toBeNull();

    grant(editor);

    await expect(actions.candidates?.(request)).resolves.toBeNull();
    expect(readCandidates).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ userId: 'planner', churchId: church.id, request }),
    );
  });

  it('keeps a stale target and preserves workspace identity across panels', async () => {
    vi.mocked(readPlanner).mockResolvedValue({ ...base, active, team });
    const first = await getPlannerAccess(params, teams);

    expect(first.view).toStrictEqual(teams);

    vi.mocked(readPlanner).mockResolvedValue({ ...base, active: { ...active, version: 4 }, team });
    const refreshed = await getPlannerAccess(params, { ...list, plan: active.id, panel: 'order' });

    expect(refreshed.workspaceKey).toBe(first.workspaceKey);
    expect(refreshed.actions.candidates).toBeDefined();

    grant(editor);

    await expect(first.actions.verify()).resolves.toBeNull();
  });

  const serviceType = {
    id: active.serviceTypeId,
    version: 2,
    name: 'Sunday',
    time: '10:00',
    timezone: 'UTC',
    venue: '',
  };

  it.each([
    { name: 'reader', role: reader },
    { name: 'editor', role: editor },
  ])('rechecks the service type version for a plan $name', async ({ role }) => {
    vi.mocked(readPlanner).mockResolvedValue({ ...base, active, types: [serviceType] });
    grant({ ...role, ...library });
    const { actions } = await getPlannerAccess(params, planView);
    await actions.verify();
    const scope = expect.objectContaining({
      target: source,
      serviceTypeVersion: serviceType.version,
    });

    expect(planStatus).toHaveBeenLastCalledWith(scope);

    vi.mocked(planStatus).mockResolvedValueOnce({ music: true, changed: true });
    const edit = { setting: 'chords', value: true } as const;

    await expect(actions.music?.preferences(edit)).resolves.toBe('changed');
    expect(planStatus).toHaveBeenLastCalledWith(scope);
  });

  it('revokes an archived list and direct archive link independently of other plans', async () => {
    grant({ ...reader, 'planner.archives': ['read'] });
    const archive = await getPlannerAccess(params, { ...list, tab: 'archived' });
    vi.mocked(readPlanner).mockResolvedValueOnce({
      ...base,
      active: { ...active, archived: true },
    });
    const archivedPlan = await getPlannerAccess(params, planView);
    vi.mocked(readPlanner).mockResolvedValueOnce({ ...base, active });
    const current = await getPlannerAccess(params, planView);
    grant(reader);

    await expect(archive.actions.verify()).resolves.toBeNull();
    await expect(archivedPlan.actions.verify()).resolves.toBeNull();
    await expect(current.actions.verify()).resolves.toStrictEqual({ changed: false, music: false });
  });

  it('applies plan details immediately with an independent write grant until revoked', async () => {
    grant({ 'planner.plans': ['read', 'write'] });
    vi.mocked(readPlanner).mockResolvedValue({ ...base, active });
    const { actions } = await getPlannerAccess(params, planView);
    const change = { type: 'plan', plan: { ...active, title: 'Sunday' } } as const;
    vi.mocked(changePlanner).mockResolvedValueOnce('ok');

    await expect(actions.change(change)).resolves.toBe('ok');
    await expect(actions.change(order)).resolves.toBe('unavailable');

    grant(reader);

    await expect(actions.verify()).resolves.toBeNull();
    await expect(actions.change(change)).resolves.toBe('unavailable');
    expect(changePlanner).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ userId: 'planner', churchId: church.id, change }),
    );
  });

  it('rejects candidate reads after account, church or installation changes', async () => {
    vi.mocked(readPlanner).mockResolvedValue({ ...base, active, team });
    const { actions } = await getPlannerAccess(params, teams);
    const request = { id: active.id, version: active.version, positionId };
    vi.mocked(getSession, partial).mockResolvedValueOnce({ user: { id: 'other' } });

    await expect(actions.candidates?.(request)).resolves.toBeNull();

    vi.mocked(getChurchSettings, partial).mockResolvedValueOnce({
      church: { ...church, slug: 'south' },
      apps: [plannerApp],
      permissions: coordinator,
    });

    await expect(actions.candidates?.(request)).resolves.toBeNull();

    vi.mocked(getChurchSettings, partial).mockResolvedValue({
      church,
      apps: [songsApp],
      permissions: coordinator,
    });

    await expect(actions.candidates?.(request)).resolves.toBeNull();
    await expect(actions.verify()).resolves.toBeNull();
    expect(readCandidates).not.toHaveBeenCalled();
  });

  it('denies verification and edits without routing after organization removal', async () => {
    vi.mocked(readPlanner).mockResolvedValue({ ...base, active, team });
    const { actions } = await getPlannerAccess(params, teams);
    vi.mocked(getOrganizations).mockResolvedValue([]);

    await expect(actions.verify()).resolves.toBeNull();

    const change = { ...source, type: 'order', order: active.order } as const;

    await expect(actions.change(change)).resolves.toBe('unavailable');
    expect(getWorkspace).toHaveBeenCalledExactlyOnceWith(params);
    expect(planStatus).not.toHaveBeenCalled();
    expect(changePlanner).not.toHaveBeenCalled();
  });

  it('distinguishes a failed membership lookup from a denial', async () => {
    const { actions } = await getPlannerAccess(params, list);
    vi.mocked(getOrganizations).mockRejectedValueOnce(new Error('Offline'));

    await expect(actions.verify()).rejects.toThrow('Offline');
  });

  it('reports only withdrawn protected notes when a plan changes', async () => {
    grant({ ...editor, 'planner.privateNotes': ['write'] });
    const category = { category: 'Production', categoryId: 'production' };
    const kept = { ...category, id: 'kept', audience: 'private', text: 'Keep' } as const;
    vi.mocked(readPlanner).mockResolvedValueOnce({
      ...base,
      active,
      extraNotes: [
        kept,
        { ...kept, id: 'removed', text: 'Private reminder' },
        { ...category, id: 'shared', audience: 'everyone', text: 'Welcome' },
      ],
    });
    const { actions } = await getPlannerAccess(params, planView);
    vi.mocked(readPlanner).mockResolvedValue({
      ...base,
      active: { ...active, version: active.version + 1 },
      extraNotes: [kept],
    });
    vi.mocked(planStatus).mockResolvedValue({ music: true, changed: true });

    await expect(actions.verify()).resolves.toStrictEqual({
      changed: true,
      music: true,
      hiddenNoteIds: ['removed'],
    });

    vi.mocked(planStatus).mockResolvedValueOnce(null);

    await expect(actions.verify()).resolves.toBeNull();
  });

  it('marks a plan stale when team access changes without a new version', async () => {
    grant(reader);
    const note = { category: 'Production', categoryId: 'production', id: 'sound', text: 'Cue' };
    vi.mocked(readPlanner).mockResolvedValueOnce({
      ...base,
      active,
      extraNotes: [{ ...note, audience: 'team', teamId: 'band' }],
    });
    const { actions } = await getPlannerAccess(params, planView);
    vi.mocked(readPlanner).mockResolvedValueOnce({ ...base, active });

    await expect(actions.verify()).resolves.toStrictEqual({
      changed: true,
      music: false,
      hiddenNoteIds: [note.id],
    });

    vi.mocked(readPlanner).mockResolvedValueOnce(null);

    await expect(actions.verify()).resolves.toBeNull();
  });

  const file = {
    id: 'guide',
    filename: 'Guide.pdf',
    contentType: 'application/pdf',
    revision: 1,
    size: 12,
    url: '/guide',
  };

  it('rechecks notes and file visibility together when a member loses team access', async () => {
    grant(reader);
    const note = { category: 'Music', categoryId: 'music', id: 'sound', text: 'Intro' };
    const recurring = { ...file, id: 'recurring', recurring: true };
    vi.mocked(readPlanner).mockResolvedValueOnce({
      ...base,
      active,
      extraNotes: [{ ...note, teamId: 'music', audience: 'team' }],
      attachments: [recurring, file, { ...file, itemId: 'item' }],
    });
    const { actions } = await getPlannerAccess(params, planView);
    vi.mocked(readPlanner).mockResolvedValueOnce({ ...base, active, attachments: [recurring] });

    await expect(actions.verify()).resolves.toStrictEqual({
      music: false,
      changed: true,
      hiddenAttachmentIds: [file.id],
      hiddenNoteIds: [note.id],
    });
    expect(readPlanner).toHaveBeenCalledTimes(2);
  });

  it('hides a withdrawn recurring file without disturbing notes', async () => {
    grant(reader);
    vi.mocked(readPlanner).mockResolvedValueOnce({
      ...base,
      active,
      attachments: [{ ...file, recurring: true }],
    });
    const { actions } = await getPlannerAccess(params, planView);
    vi.mocked(readPlanner).mockResolvedValueOnce({ ...base, active });

    await expect(actions.verify()).resolves.toStrictEqual({
      music: false,
      changed: true,
      hiddenAttachmentIds: [file.id],
    });
  });

  it('skips membership lookups for media managers with no other protected content', async () => {
    grant({ ...reader, 'planner.media': ['write'] });
    vi.mocked(readPlanner).mockResolvedValue({ ...base, active, attachments: [file] });
    const { actions } = await getPlannerAccess(params, planView);

    await expect(actions.verify()).resolves.toStrictEqual({ changed: false, music: false });
    expect(readPlanner).toHaveBeenCalledOnce();
  });

  it('closes a delegated roster after leadership changes without another save', async () => {
    grant({ ...teamReader, 'planner.teamRequests': ['write'] });
    const position = {
      id: positionId,
      name: 'Sound',
      serviceId: null,
      status: 'open',
      led: true,
      overlap: false,
      unavailable: false,
    } as const;
    vi.mocked(readPlanner).mockResolvedValue({ ...base, active, team: { positions: [position] } });
    const { actions } = await getPlannerAccess(params, teams);

    await expect(actions.verify()).resolves.toStrictEqual({ changed: false, music: false });

    vi.mocked(readPlanner).mockResolvedValueOnce({ ...base, active, team });

    await expect(actions.verify()).resolves.toBeNull();
  });

  it('keeps roster parameters out of candidate lookup errors', async () => {
    vi.mocked(readPlanner).mockResolvedValue({ ...base, active, team });
    vi.mocked(readCandidates).mockRejectedValueOnce(new Error('Private roster'));
    const { actions } = await getPlannerAccess(params, teams);
    const request = { id: active.id, version: active.version, positionId };

    await expect(actions.candidates?.(request)).rejects.toThrow('Planner candidate lookup failed');
  });

  it('keeps withdrawal controls without opening candidate lookup', async () => {
    const position = { name: 'Sound', serviceId: null, overlap: false, unavailable: false };
    const volunteer = { userId: 'sam', name: 'Sam' };
    vi.mocked(readPlanner).mockResolvedValue({
      ...base,
      active: { ...active, cancelled: true },
      team: {
        withdrawOnly: true,
        positions: [
          { ...position, id: positionId, status: 'revoked' },
          { ...position, id: 'second', status: 'accepted', volunteer },
        ],
      },
    });
    const { actions } = await getPlannerAccess(params, teams);

    expect(actions.candidates).toBeUndefined();

    const flags = { overlap: false, unavailable: false };
    const reviewedWarnings = [
      { ...flags, id: positionId, status: 'revoked', volunteer: undefined },
      { ...flags, id: 'second', status: 'accepted', volunteer: { userId: volunteer.userId } },
    ];
    await actions.verify();

    expect(planStatus).toHaveBeenCalledWith(expect.objectContaining({ reviewedWarnings }));

    await actions.schedule?.({ ...source, type: 'assign', positionId, userId: null });

    expect(changeSchedule).toHaveBeenCalledWith(expect.objectContaining({ reviewedWarnings }));
  });

  it('drops staffing targets and editing controls for readers', async () => {
    grant(reader);
    vi.mocked(readPlanner).mockResolvedValue({ ...base, active });
    const { actions, view, rights } = await getPlannerAccess(params, teams);

    expect(view).toStrictEqual({ ...list, plan: active.id });
    expect(rights).toMatchObject({ canEditDetails: false, canEditOrder: false });
    expect(actions.schedule).toBeUndefined();
    expect(actions.candidates).toBeUndefined();
    expect(actions.completion).toBeUndefined();
  });

  it('binds music to the displayed plan and drops library access separately', async () => {
    grant({ ...reader, 'songs.library': ['read'] });
    vi.mocked(readPlanner).mockResolvedValue({ ...base, active });
    const { actions } = await getPlannerAccess(params, planView);
    await actions.music?.rehearse();

    expect(readPlannerMusic).toHaveBeenCalledWith(
      expect.objectContaining({
        target: source,
        songs: { userId: 'planner', canEdit: false },
      }),
    );

    grant(reader);

    await expect(actions.verify()).resolves.toStrictEqual({ changed: false, music: false });
    expect(planStatus).toHaveBeenCalledWith(expect.objectContaining({ songs: undefined }));

    const query = { type: 'revision', revisionId: crypto.randomUUID() } as const;

    await expect(actions.music?.lookup(query)).resolves.toBeNull();
  });

  it.each([
    { name: 'reporter', role: reporter },
    { name: 'order editor', role: editor },
  ])('keeps song lookup available to a $name until revoked', async ({ role }) => {
    vi.mocked(readPlanner).mockResolvedValue({ ...base, active });
    const query = { type: 'revision', revisionId: crypto.randomUUID() } as const;
    vi.mocked(lookupSong).mockResolvedValue({ type: 'revision' });
    grant({ ...role, ...library });
    const { actions } = await getPlannerAccess(params, planView);
    await actions.music?.lookup(query);

    expect(readPlannerMusic).toHaveBeenCalledWith(
      expect.objectContaining({ target: source, previewId: query.revisionId }),
    );

    grant({ ...reader, ...library });

    await expect(actions.music?.lookup(query)).resolves.toBeNull();
    expect(lookupSong).toHaveBeenCalledOnce();
  });

  it('requires both history and order grants for key recall on the saved plan', async () => {
    vi.mocked(readPlanner).mockResolvedValue({ ...base, active, types: [serviceType] });
    const history = { ...reader, ...library, 'planner.history': ['read'] } as const;
    grant({ ...editor, ...history });
    const { actions } = await getPlannerAccess(params, planView);
    const input = { revisionId: crypto.randomUUID(), positionId, key: 'G' };
    await actions.music?.recall?.(input);

    expect(recallKey).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ target: source, input, serviceTypeVersion: serviceType.version }),
    );

    grant(history);

    await expect(actions.music?.recall?.(input)).resolves.toBeNull();

    const refreshed = await getPlannerAccess(params, planView);

    expect(refreshed.actions.music?.history).toBeDefined();
    expect(refreshed.actions.music?.recall).toBeUndefined();
  });

  it('keeps manual songs available in Music without library access', async () => {
    grant(reader);
    const song: OrderItem = {
      id: crypto.randomUUID(),
      kind: 'song',
      section: 'during',
      title: 'Light',
      key: 'G',
      leader: '',
      duration: 120,
      cue: '',
      notes: '',
      music: '',
      technical: '',
      serviceIds: null,
    };
    const plan = { ...active, order: { ...active.order, items: [song] } };
    vi.mocked(readPlanner).mockResolvedValue({ ...base, active: plan });
    const view = { ...planView, panel: 'music' } as const;
    const access = await getPlannerAccess(params, view);

    expect(access.view).toStrictEqual(view);
    expect(access.actions.music).toBeUndefined();
    await expect(access.actions.verify()).resolves.toStrictEqual({ changed: false, music: false });

    vi.mocked(readPlanner).mockResolvedValue({ ...base, active });
    const empty = await getPlannerAccess(params, view);

    expect(empty.view?.panel).toBe('order');
  });

  it('loads one report from the displayed plan with current Songs access', async () => {
    grant({ ...reporter, 'songs.library': ['read'] });
    const serviceId = crypto.randomUUID();
    const completions = [{ serviceId, completed: false }];
    vi.mocked(readPlanner).mockResolvedValue({ ...base, active, completions });
    const { actions } = await getPlannerAccess(params, planView);

    expect(actions.candidates).toBeUndefined();
    await expect(actions.verify()).resolves.toStrictEqual({ changed: false, music: false });
    expect(readCompletion).not.toHaveBeenCalled();

    grant(reporter);
    await actions.completion?.load(serviceId);

    expect(readCompletion).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        serviceId,
        target: source,
        songs: undefined,
      }),
    );
  });

  it.each([
    { lost: 'reporting', remaining: reader },
    { lost: 'read', remaining: { 'planner.reports': ['write'] } as const },
  ])('closes completion reporting after loss of the $lost grant', async ({ remaining }) => {
    grant(reporter);
    const report = { serviceId: crypto.randomUUID(), token: null, songs: [] };
    const completions = [{ serviceId: report.serviceId, completed: false }];
    vi.mocked(readPlanner).mockResolvedValue({ ...base, active, completions });
    const { actions } = await getPlannerAccess(params, planView);
    grant(remaining);

    await expect(actions.verify()).resolves.toBeNull();
    await expect(actions.completion?.load(report.serviceId)).resolves.toBeNull();
    expect(readCompletion).not.toHaveBeenCalled();
    await expect(actions.completion?.save(report)).resolves.toBe('unavailable');
    expect(saveCompletion).not.toHaveBeenCalled();
  });
});

function routeParams(url: string) {
  return Object.fromEntries(new URL(url, 'https://example.test').searchParams);
}

describe('Private Planner filters', () => {
  const root = '/acme/north/planner';

  beforeEach(() => {
    openWorkspace();
    const jar = new NextResponse().cookies;
    vi.mocked(cookies, { partial: true }).mockResolvedValue({
      get: jar.get.bind(jar),
      set: jar.set.bind(jar),
    });
    vi.mocked(readOverview).mockResolvedValue(overview);
  });

  it('restores a search for the paged list and detail after a second search', async () => {
    const initial = await getPlannerAccess(params, plannerView({}));
    const search = 'Private sermon';
    const filterId = await initial.saveFilters({ search: `  ${search}  ` });

    expect.assert(filterId);

    const url = plannerPath(root, { ...list, filterId, search });
    const detailUrl = plannerPath(root, { ...teams, filterId, search });

    expect(url + detailUrl).not.toMatch(/Private|sermon|q=/u);

    await initial.saveFilters({ search: 'Another title' });
    vi.mocked(readPlanner).mockResolvedValueOnce({ ...base, active, team });
    const detail = await getPlannerAccess(params, plannerView(routeParams(detailUrl)));

    expect(detail.view).toStrictEqual({ ...teams, search });

    const back = await getPlannerAccess(params, plannerView(routeParams(url)));

    expect(back.view).toStrictEqual({ ...list, search });
    expect(readPlanner).toHaveBeenLastCalledWith(expect.objectContaining({ view: back.view }));
  });

  it('bounds encrypted history to one cookie at the localized Planner path', async () => {
    const french = { ...params, locale: 'fr' };
    const initial = await getOverviewAccess(french, period);
    const filters = { series: '河'.repeat(160), season: '夏'.repeat(160) };
    const first = await initial.saveFilters(filters);
    await initial.saveFilters(filters);
    const latest = await initial.saveFilters(filters);
    const jar = await cookies();
    const cookie = jar.get('planner-filters');

    expect(cookie).toMatchObject({ httpOnly: true, path: `/fr${root}`, sameSite: 'lax' });
    expect(cookie?.value).not.toContain(filters.series);
    expect(cookie?.value.length).toBeLessThan(4000);

    const expired = await getOverviewAccess(french, { ...period, filterId: first ?? undefined });
    const current = await getOverviewAccess(french, { ...period, filterId: latest ?? undefined });

    expect(expired.view.series).toBeUndefined();
    expect(current.view).toMatchObject(filters);
  });

  it('restores series and season through an Overview link and its return path', async () => {
    const initial = await getOverviewAccess(params, period);
    const filters = { series: 'Private series', season: 'Private season' };
    const filterId = await initial.saveFilters(filters);

    expect.assert(filterId);

    const url = overviewPath(root, { ...period, ...filters, filterId });
    const page = await getOverviewAccess(params, overviewView(routeParams(url)));
    const link = overviewLinks(root, page).planLink({ ...teams, search: undefined });
    const detail = await getPlannerAccess(params, plannerView(routeParams(link)));

    expect(detail.view?.returnTo).toMatchObject({ ...period, ...filters });

    const backUrl = overviewPath(root, { ...detail.view?.returnTo, filterId: detail.filterId });

    expect(backUrl).toBe(url);
    expect(url + link).not.toMatch(/Private|series|season/u);

    const back = await getOverviewAccess(params, overviewView(routeParams(backUrl)));

    expect(back.view).toMatchObject({ ...period, ...filters });
    expect(readOverview).toHaveBeenLastCalledWith(expect.objectContaining({ view: back.view }));
  });

  it('ignores a prior search after a church slug is reassigned', async () => {
    const initial = await getPlannerAccess(params, plannerView({}));
    const filterId = await initial.saveFilters({ search: 'Private sermon' });

    expect.assert(filterId);

    const route = plannerView({ filter: filterId });
    const otherChurch = { ...church, id: 'replacement' };
    vi.mocked(getWorkspace, partial).mockResolvedValueOnce({ church: otherChurch });
    vi.mocked(getChurchSettings, partial).mockResolvedValueOnce({
      church: otherChurch,
      apps: [plannerApp],
      permissions: reader,
    });
    const other = await getPlannerAccess(params, route);

    expect(other.view?.search).toBeUndefined();
    expect(other.filterId).toBeUndefined();
  });

  it.each([
    { userId: 'planner', id: 'second-login' },
    { userId: 'guest', id: 'login' },
  ])('ignores a prior search for $userId on $id', async ({ userId, id }) => {
    const initial = await getPlannerAccess(params, plannerView({}));
    const filterId = await initial.saveFilters({ search: 'Private sermon' });

    expect.assert(filterId);

    const session = { user: { id: userId }, session: { id } };
    vi.mocked(getSession, partial).mockResolvedValue(session);
    vi.mocked(getDashboardSession, partial).mockResolvedValue(session);
    const page = await getPlannerAccess(params, plannerView({ filter: filterId }));

    expect(page.view?.search).toBeUndefined();
    expect(page.filterId).toBeUndefined();

    vi.mocked(getOrganizations).mockResolvedValue([]);

    await expect(initial.saveFilters({ search: 'stale' })).resolves.toBeNull();
  });
});

describe(getScheduleAccess, () => {
  beforeEach(openWorkspace);

  afterEach(() => vi.restoreAllMocks());

  it('loads the requested personal page for the signed-in volunteer', async () => {
    grant(reader);
    const personal = { page: 2, hasNext: false, duties: [], dates: [], calendarGeneration: null };
    vi.mocked(readPersonalSchedule).mockResolvedValueOnce(personal);
    const { page } = plannerView({ page: '3' });
    const access = await getScheduleAccess(params, { personalPage: page });

    expect(access.personal).toStrictEqual(personal);
    expect(readPersonalSchedule).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ churchId: church.id, userId: 'planner', page: 2 }),
    );
    expect(readOpenings).not.toHaveBeenCalled();
  });

  it('keeps the notification default on the initial schedule and inbox refresh', async () => {
    grant(reader);
    vi.mocked(readPersonalSchedule).mockResolvedValueOnce({
      page: 0,
      hasNext: false,
      duties: [],
      dates: [],
      calendarGeneration: null,
    });
    const page = await getScheduleAccess({ ...params, locale: 'fr' }, { personalPage: 0 });
    await page.communication?.load();
    const locales = vi.mocked(readCommunications).mock.calls.map(([input]) => input.locale);

    expect(locales).toStrictEqual(['en', 'en']);
  });

  it('keeps signup and substitute lookup personal and rechecks the signed-in member', async () => {
    grant(reader);
    vi.mocked(readPersonalSchedule).mockResolvedValueOnce({
      page: 0,
      hasNext: false,
      duties: [],
      dates: [],
      calendarGeneration: null,
    });
    vi.mocked(changeSchedule).mockResolvedValue('ok');
    vi.mocked(readSubstitutes).mockResolvedValue({ version: 1, people: [] });
    const page = await getScheduleAccess(params, { personalPage: 0 });
    const target = { id: 'plan', version: 1, positionId: 'seat' };
    const signup = { ...target, type: 'signup', offerId: 'offer' } as const;
    const request = { id: target.id, requestId: 'request' };

    await expect(page.onChange?.({ ...target, type: 'sheet', open: true })).resolves.toBe(
      'unavailable',
    );
    await expect(page.onChange?.(signup)).resolves.toBe('ok');

    await page.onSubstitutes?.(request);
    grant({});

    await expect(page.onChange?.(signup)).resolves.toBe('unavailable');
    await expect(page.onSubstitutes?.(request)).resolves.toBeNull();
    expect(readSubstitutes).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        churchId: church.id,
        userId: 'planner',
        request,
      }),
    );
  });

  it('binds personal availability changes to the signed-in member and rechecks access', async () => {
    grant(reader);
    vi.mocked(readPersonalSchedule).mockResolvedValueOnce({
      page: 0,
      hasNext: false,
      duties: [],
      dates: [],
      calendarGeneration: null,
    });
    vi.mocked(changeSchedule).mockResolvedValue('ok');
    const page = await getScheduleAccess(params, { personalPage: 0 });
    const change = {
      type: 'settings',
      version: crypto.randomUUID(),
      edit: { kind: 'sharing', enabled: true },
    } as const;

    await expect(page.onChange?.(change)).resolves.toBe('ok');

    grant({});

    await expect(page.onChange?.(change)).resolves.toBe('unavailable');
    expect(changeSchedule).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ churchId: church.id, userId: 'planner', change }),
    );
  });

  it('revokes chat history and preferences when the account leaves the church', async () => {
    grant(reader);
    vi.mocked(readPersonalSchedule).mockResolvedValueOnce({
      page: 0,
      hasNext: false,
      duties: [],
      dates: [],
      calendarGeneration: null,
    });
    const page = await getScheduleAccess(params, { personalPage: 0 });
    grant({});

    await expect(page.communication?.load()).resolves.toBeNull();
    await expect(page.communication?.save({ type: 'unsubscribe' })).resolves.toBe('unavailable');
    expect(readCommunications).toHaveBeenCalledOnce();
    expect(changeCommunications).not.toHaveBeenCalled();
  });

  it('keeps roster membership IDs out of openings errors, logs and telemetry', async () => {
    const marker = 'private-organization-membership';
    const roster = JSON.stringify({ volunteer: marker });
    const failure = new DrizzleQueryError('select openings', [roster], new Error(marker));
    vi.mocked(readOpenings).mockRejectedValueOnce(failure);
    const log = vi.spyOn(appRuntime.logger, 'error');
    const output = vi.spyOn(console, 'error').mockImplementation(() => {});
    const request = getScheduleAccess(params, { page: 0 });

    await expect(request).rejects.toThrow(/^Planner openings failed$/u);
    await expect(request).rejects.not.toHaveProperty('cause');
    await expect(request).rejects.not.toHaveProperty('params');

    for (const report of [log, output, captureException, captureRequestError]) {
      expect(report).not.toHaveBeenCalled();
    }
  });
});

async function plannerWrites() {
  grant({
    ...coordinator,
    ...reporter,
    'songs.library': ['read'],
  });
  const report = { serviceId: crypto.randomUUID(), token: null, songs: [] };
  const completions = [{ serviceId: report.serviceId, completed: false }];
  vi.mocked(readPlanner).mockResolvedValue({ ...base, active, completions });
  vi.mocked(readOverview).mockResolvedValue(overview);
  const songs = await getSongPlanActions({
    ...params,
    userId: 'planner',
    churchId: church.id,
    organizationId: church.organizationId,
  });
  const { actions } = await getPlannerAccess(params, planView);
  const plans = await getOverviewAccess(params, period);
  const song = {
    ...source,
    type: 'appendSong',
    revisionId: crypto.randomUUID(),
    key: 'G',
  } as const;
  return {
    change: async () => await actions.change({ ...source, type: 'order', order: active.order }),
    append: async () => await songs?.add?.append(song),
    completion: async () => await actions.completion?.save(report),
    batch: async () => await plans.actions?.batch(rotation, 'review'),
    copy: async () => await plans.actions?.copy(copy),
  };
}

describe.each([
  { action: 'change', query: vi.mocked(changePlanner), validation: 'invalid' },
  { action: 'append', query: vi.mocked(changePlanner), validation: 'invalid_chart' },
  { action: 'completion', query: vi.mocked(saveCompletion), validation: 'invalid_order' },
  { action: 'batch', query: vi.mocked(planBatch), validation: 'invalid_range' },
  { action: 'copy', query: vi.mocked(copyItems), validation: 'copy_mismatch' },
] as const)('Planner $action', ({ action, query, validation }) => {
  beforeEach(openWorkspace);

  afterEach(() => vi.restoreAllMocks());

  it('keeps private query parameters out of responses, logs and telemetry', async () => {
    const writes = await plannerWrites();
    const marker = 'private-planner-parameter';
    const error = new DrizzleQueryError('update planner_plan', [marker], new Error(marker));
    query.mockRejectedValueOnce(error);
    // The application logger feeds both the console and OpenTelemetry.
    const log = vi.spyOn(appRuntime.logger, 'error');
    const output = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(writes[action]()).resolves.toBe('failed');
    expect(log).toHaveBeenCalledExactlyOnceWith('Planner change failed');
    expect(output).toHaveBeenCalledExactlyOnceWith(expect.not.stringContaining(marker));

    for (const capture of [captureException, captureRequestError]) {
      expect(capture).not.toHaveBeenCalled();
    }

    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it.each(['conflict', validation] as const)('returns %s without refreshing', async (result) => {
    const writes = await plannerWrites();
    query.mockResolvedValueOnce(result);

    await expect(writes[action]()).resolves.toBe(result);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('refreshes the planner on success', async () => {
    const writes = await plannerWrites();
    query.mockResolvedValueOnce('ok');

    await expect(writes[action]()).resolves.toBe('ok');
    expect(revalidatePath).toHaveBeenCalledOnce();
  });
});

describe(getOverviewAccess, () => {
  beforeEach(openWorkspace);

  it('restricts creation from Compare weeks to new plans with a current grant', async () => {
    grant(editor);
    vi.mocked(readOverview).mockResolvedValue(overview);
    vi.mocked(changePlanner).mockResolvedValue('ok');
    const { actions } = await getOverviewAccess(params, period);
    const create = { type: 'plan', plan: { ...active, version: 0 } } as const;

    await expect(actions?.create?.({ type: 'plan', plan: active })).resolves.toBe('unavailable');
    await expect(actions?.create?.(create)).resolves.toBe('ok');

    grant(reader);

    await expect(actions?.create?.(create)).resolves.toBe('unavailable');
    expect(changePlanner).toHaveBeenCalledOnce();
  });

  it('keeps the rolling Overview mounted at midnight until the user selects a period', async () => {
    const tomorrow = { from: '2027-05-10', to: '2027-06-06' };
    vi.mocked(readOverview)
      .mockResolvedValueOnce({ ...overview, period: { from: list.day, to: '2027-06-05' } })
      .mockResolvedValue({ ...overview, period: tomorrow });
    const first = await getOverviewAccess(params, {});
    const refreshed = await getOverviewAccess(params, {});
    const selected = await getOverviewAccess(params, tomorrow);

    expect(refreshed.overview.period).not.toStrictEqual(first.overview.period);
    expect(refreshed.workspaceKey).toBe(first.workspaceKey);
    expect(selected.workspaceKey).not.toBe(first.workspaceKey);
  });

  it('returns a batch preview without refreshing the planner', async () => {
    vi.mocked(readOverview).mockResolvedValue(overview);
    const { actions } = await getOverviewAccess(params, period);
    const review = { fingerprint: 'review', dates: [{ date: list.day }] };
    vi.mocked(planBatch).mockResolvedValueOnce(review);

    await expect(actions?.batch(rotation)).resolves.toStrictEqual(review);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('removes rotations and roster state while retaining editor access', async () => {
    vi.mocked(readOverview).mockResolvedValueOnce({ ...overview, team: { people: [], roles: [] } });
    const first = await getOverviewAccess(params, period);
    grant(editor);

    await expect(first.actions?.batch(rotation)).resolves.toBe('unavailable');
    expect(planBatch).not.toHaveBeenCalled();

    vi.mocked(readOverview).mockResolvedValueOnce(overview);
    const refreshed = await getOverviewAccess(params, period);

    expect(refreshed.workspaceKey).not.toBe(first.workspaceKey);
    expect(refreshed.actions?.copy).toBeDefined();
  });

  it('binds both copy reads to the resolved period when comparing plans', async () => {
    vi.mocked(readOverview).mockResolvedValue({ ...overview, compare: true });
    const { actions } = await getOverviewAccess(params, {
      serviceTypeId: period.serviceTypeId,
      compare: true,
    });
    vi.mocked(readCopySources).mockResolvedValue([source.id]);

    await expect(actions?.sources([source])).resolves.toStrictEqual([source.id]);
    expect(readCopySources).toHaveBeenCalledWith(
      expect.objectContaining({ period, churchId: church.id }),
    );

    vi.mocked(readCopyChoices).mockResolvedValue([]);

    await expect(actions?.choices(source)).resolves.toStrictEqual([]);
    expect(readCopyChoices).toHaveBeenCalledWith(
      expect.objectContaining({ period, churchId: church.id, source }),
    );
  });

  it.each([copy.destination, { ...source, version: 99 }])(
    'rejects a hidden or stale overview target before reading or writing in case %#',
    async (hidden) => {
      grant({ ...coordinator, 'planner.requests': ['write'] });
      vi.mocked(readOverview).mockResolvedValue({
        ...overview,
        team: { roles: [], people: [] },
        plans: overview.plans.map((plan) => ({
          ...plan,
          series: plan.id === source.id ? 'Water' : 'Other',
        })),
      });
      const { actions } = await getOverviewAccess(params, { ...period, series: 'Water' });
      const plans = [hidden];
      const results = await Promise.all([
        actions?.matrix?.({ type: 'cell', positionId: 'seat', plans }),
        actions?.batch({ ...rotation, plans }),
        actions?.automatic?.({ type: 'review', choices: [], plans }),
        actions?.mailing?.preview({ plans, audience: 'request' }),
        actions?.sources(plans),
        actions?.choices(hidden),
        actions?.copy({ ...copy, destination: hidden }),
      ]);

      expect(results).toStrictEqual([
        'conflict',
        'conflict',
        'conflict',
        null,
        null,
        null,
        'conflict',
      ]);

      for (const query of [staffMatrix, planBatch]) {
        expect(query).not.toHaveBeenCalled();
      }

      expect(copyItems).not.toHaveBeenCalled();
      expect(previewMailing).not.toHaveBeenCalled();
      expect(automaticSchedule).not.toHaveBeenCalled();
    },
  );

  it('refuses both copy reads after edit loss', async () => {
    vi.mocked(readOverview).mockResolvedValue(overview);
    const { actions } = await getOverviewAccess(params, period);
    grant(reader);

    await expect(actions?.sources([source])).resolves.toBeNull();
    await expect(actions?.choices(source)).resolves.toBeNull();
    expect(readCopySources).not.toHaveBeenCalled();
    expect(readCopyChoices).not.toHaveBeenCalled();
  });

  it('refuses batch and copy actions after edit loss', async () => {
    vi.mocked(readOverview).mockResolvedValue(overview);
    const { actions } = await getOverviewAccess(params, period);
    grant(reader);

    await expect(actions?.batch(rotation)).resolves.toBe('unavailable');
    await expect(actions?.copy(copy)).resolves.toBe('unavailable');
    expect(copyItems).not.toHaveBeenCalled();

    const refreshed = await getOverviewAccess(params, period);

    expect(refreshed.actions).toBeUndefined();
  });
});

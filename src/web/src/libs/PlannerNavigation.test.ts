import { plannerApp } from '@sundae/app-planner/definition';
import { plannerViewSchema } from '@sundae/app-planner/validations/view';
import { songsApp } from '@sundae/app-songs/definition';
import { createAppCatalog, resolveEnabledApps } from '@sundae/libs/registry';
import { describe, expect, it } from 'vitest';
import { navigationFor } from './Apps';
import { resolveDashboardApps } from './DashboardNavigation';
import {
  overviewLinks,
  overviewPath,
  overviewView,
  plannerPath,
  plannerView,
} from './PlannerNavigation';

function params(url: string) {
  return Object.fromEntries(new URL(url, 'https://example.test').searchParams);
}

describe(plannerPath, () => {
  const path = '/fr/acme/north/planner';
  const plan = crypto.randomUUID();
  const serviceId = crypto.randomUUID();
  const itemId = crypto.randomUUID();
  const positionId = crypto.randomUUID();
  const serviceTypeId = crypto.randomUUID();
  const index = {
    tab: 'past',
    page: 3,
    serviceTypeId,
    month: '2027-05',
    day: '2027-05-09',
    groupId: serviceTypeId,
    focusPlanId: plan,
  } as const;

  it('restores legacy review links on the saved order with the original targets', () => {
    const view = { ...index, layout: 'agenda', plan, serviceId, itemId } as const;
    const legacy = { ...params(plannerPath(path, view)), panel: 'review', published: '1' };
    const restored = plannerView(legacy);

    expect(plannerViewSchema.parse(restored)).toStrictEqual(view);
    expect(plannerPath(path, restored)).not.toMatch(/review|published/u);
    expect(plannerView({ layout: 'calendar' }).layout).toBe('calendar');
    expect(plannerView({ layout: 'other' })).not.toHaveProperty('layout');
  });

  it('keeps agenda grouping and date order through plan links', () => {
    const view = {
      ...index,
      layout: 'agenda',
      groupBy: 'serviceType',
      sort: 'desc',
      plan,
    } as const;

    expect(plannerViewSchema.parse(plannerView(params(plannerPath(path, view))))).toStrictEqual(
      view,
    );
    expect(plannerView({ groupBy: 'month', sort: 'other' })).toStrictEqual({
      tab: 'upcoming',
      page: 0,
    });
  });

  it('restores a filtered index without selecting the focused plan', () => {
    const url = plannerPath(path, index);
    const restored = plannerView(params(url));

    expect(restored).toStrictEqual(index);
    expect(restored.plan).toBeUndefined();
    expect(plannerViewSchema.parse(restored)).toStrictEqual(index);

    const detail = { ...index, plan, serviceId, panel: 'order', itemId } as const;
    const selected = plannerView(params(plannerPath(path, detail)));

    expect(plannerViewSchema.parse(selected)).toStrictEqual(detail);
  });

  it('preserves the Live time and comparison return without item or position targets', () => {
    const returnTo = {
      type: 'overview',
      from: '2027-05-01',
      to: '2027-05-28',
      compare: true,
      column: plan,
    } as const;
    const view = { ...index, plan, panel: 'live', serviceId, returnTo } as const;
    const url = plannerPath(path, { ...view, itemId, positionId });

    expect(plannerViewSchema.parse(plannerView(params(url)))).toStrictEqual(view);
    expect(plannerView({ plan, panel: 'live', service: 'bad' }).panel).toBe('order');
  });

  it('retains the Music panel and service without staffing targets', () => {
    const view = { ...index, plan, serviceId, panel: 'music', itemId } as const;
    const url = plannerPath(path, { ...view, positionId });

    expect(plannerViewSchema.parse(plannerView(params(url)))).toStrictEqual(view);

    const teams = plannerView({ plan, panel: 'teams', position: positionId, published: '1' });

    expect(teams).toStrictEqual({ tab: 'upcoming', page: 0, plan, panel: 'teams', positionId });
    expect(plannerPath(path, { ...teams, itemId })).toBe(
      `${path}?plan=${plan}&panel=teams&position=${positionId}`,
    );
  });

  it('keeps only the filter reference on a link to a specific position', () => {
    const returnTo = {
      type: 'overview',
      from: '2027-05-01',
      to: '2027-05-28',
      compare: true,
      serviceTypeId,
    } as const;
    const view = {
      tab: 'upcoming',
      page: 0,
      plan,
      panel: 'teams',
      serviceId,
      positionId,
      returnTo,
    } as const;
    const filterId = crypto.randomUUID();
    const url = plannerPath(path, {
      ...view,
      itemId,
      filterId,
      returnTo: { ...returnTo, series: 'Living water', season: 'Pâques & Pentecôte' },
    });

    expect(url).not.toMatch(/series|season|Living|Pentec/u);
    expect(plannerView(params(url))).toStrictEqual({ ...view, filterId });
  });

  it('drops detail parameters on the index and ignores invalid selections on a plan', () => {
    const detail = { panel: 'teams', service: serviceId, position: positionId, item: itemId };

    expect(plannerPath(path, plannerView(detail))).toBe(path);

    const invalid = { plan, service: 'bad', panel: 'bad', item: [itemId], position: positionId };

    expect(plannerPath(path, plannerView(invalid))).toBe(`${path}?plan=${plan}`);
    expect(plannerViewSchema.safeParse(plannerView({ plan: [plan, plan] })).success).toBeFalsy();
    expect(plannerViewSchema.safeParse(plannerView({ plan: 'unknown' })).success).toBeFalsy();
  });

  it('discards item and position targets when their service is malformed', () => {
    const item = plannerView({ plan, panel: 'order', item: itemId, service: 'bad' });
    const team = { plan, panel: 'teams', position: positionId };
    const position = plannerView({ ...team, service: [serviceId] });

    expect(item.itemId).toBeUndefined();
    expect(position.positionId).toBeUndefined();
  });

  it('omits private search text in both directions and accepts leap days', () => {
    const view = plannerView({ q: '  Eau vive ', day: '2028-02-29', month: '2028-02' });

    expect(view).toStrictEqual({ tab: 'upcoming', page: 0, day: '2028-02-29', month: '2028-02' });

    const filterId = crypto.randomUUID();
    const url = plannerPath(path, { ...view, filterId, search: 'Eau & lumière' });

    expect(params(url)).toStrictEqual({ filter: filterId, day: view.day, month: view.month });
    expect(plannerView(params(url))).toStrictEqual({ ...view, filterId });
    expect(plannerPath(path, { ...view, filterId: 'private' })).not.toContain('private');
  });

  it.each([
    { panel: 'order', itemId },
    { plan, panel: 'teams', positionId, published: true },
    { plan, panel: 'review' },
    { plan, panel: 'music', positionId },
    { plan, panel: 'teams', itemId },
    { plan, returnTo: 'https://example.test' },
    {
      plan,
      returnTo: { type: 'overview', from: '2027-05-01', to: '2027-05-28', userId: 'private' },
    },
  ])('rejects invalid detail state at the query boundary in case %#', (input) => {
    expect(plannerViewSchema.safeParse({ ...index, ...input }).success).toBeFalsy();
  });

  it.each([
    { q: '   ', day: '2027-02-29', month: '2027-13' },
    { q: 'a'.repeat(161), day: '0000-01-01', month: '2027-1' },
    { q: 'two\nlines', day: ['2027-05-09'], page: '1000002' },
    { q: ['one', 'two'], group: 'Production', focus: 'private' },
  ])('ignores malformed index parameters in case %#', (input) => {
    expect(plannerPath(path, plannerView(input))).toBe(path);
  });

  it.each([
    { returnTo: 'https://example.test', from: '2027-05-01', to: '2027-05-28' },
    { returnTo: 'overview', from: '2027-05-01', to: '2027-04-30' },
    { returnTo: 'overview', from: '2027-05-01', to: '2028-05-01' },
    { returnTo: 'overview', from: '2027-05-01', to: '2027-05-28', column: ['a', 'b'] },
  ])('discards unsafe return state and private parameters in case %#', (input) => {
    const view = plannerView({ ...input, plan, notes: 'private', userId: 'private' });

    expect(view.returnTo).toBeUndefined();
    expect(plannerPath(path, view)).toBe(`${path}?plan=${plan}`);
  });

  it('restores a localized, filtered view without exposing plan details', () => {
    const view = {
      tab: 'archived',
      page: 2,
      serviceTypeId: 'choir',
      plan: 'sunday',
      notes: 'private',
    } as const;
    const url = plannerPath(path, view);

    expect(url).toBe(`${path}?tab=archived&type=choir&page=3&plan=sunday`);
    expect(plannerView(params(url))).toStrictEqual({
      tab: 'archived',
      page: 2,
      serviceTypeId: 'choir',
      plan: 'sunday',
    });
  });

  it('drops obsolete source and version parameters from member links', () => {
    const view = plannerView({ plan: 'sunday', published: '1', version: '3' });

    expect(view).toStrictEqual({ tab: 'upcoming', page: 0, plan: 'sunday' });
    expect(plannerPath(path, view)).toBe(`${path}?plan=sunday`);
  });

  it('scopes a service selection to its plan', () => {
    const service = crypto.randomUUID();
    const view = plannerView({ plan: 'sunday', service, published: '1' });

    expect(view.serviceId).toBe(service);
    expect(plannerPath(path, view)).toBe(`${path}?plan=sunday&service=${service}`);
    expect(plannerPath(path, { ...view, plan: undefined })).toBe(path);
    expect(plannerView({ service }).serviceId).toBeUndefined();
    expect(plannerView({ plan: 'sunday', service: [service, service] }).serviceId).toBeUndefined();
  });

  it('opens the first upcoming page for unknown tabs and negative pages', () => {
    expect(plannerPath(path, plannerView({ tab: 'unknown', page: '-1' }))).toBe(path);
  });
});

describe(overviewLinks, () => {
  const root = '/fr/acme/~users/planner';
  const period = { from: '2027-05-01', to: '2027-05-28', serviceTypeId: crypto.randomUUID() };
  const overview = { period, compare: true };
  const view = { ...period, compare: true };
  const filterId = crypto.randomUUID();
  const links = overviewLinks(root, { overview, view, filterId });

  it('returns to the selected column with the same private filter reference', () => {
    const column = crypto.randomUUID();
    const selected = overviewView(params(links.columnPath(column)));

    expect(selected).toStrictEqual({ ...view, column, filterId });

    const page = overviewLinks(root, { overview, view: selected, filterId });
    const detail = plannerView(params(page.planLink({ tab: 'past', page: 0, plan: column })));

    expect(detail.filterId).toBe(filterId);
    expect(detail.returnTo).toStrictEqual({ type: 'overview', ...view, column });
    expect(overviewView({ column: 'bad' })).not.toHaveProperty('column');
  });

  it('omits series and season from localized comparison links', () => {
    const url = overviewPath(root, { ...view, filterId, series: 'Living water', season: 'Easter' });

    expect(url.split('?')[0]).toBe(`${root}/overview`);
    expect(params(url)).toStrictEqual({
      from: period.from,
      to: period.to,
      compare: '1',
      type: period.serviceTypeId,
      filter: filterId,
    });
    expect(overviewView(params(url))).toStrictEqual({ ...view, filterId });
  });

  it('adds the resolved period to item links and honors a supplied position return', () => {
    const target = {
      tab: 'past',
      page: 0,
      plan: crypto.randomUUID(),
      serviceId: crypto.randomUUID(),
    } as const;
    const item = { ...target, panel: 'order', itemId: crypto.randomUUID() } as const;
    const detail = plannerView(params(links.planLink(item)));

    expect(detail).toStrictEqual({ ...item, filterId, returnTo: { type: 'overview', ...view } });

    const position = {
      ...target,
      panel: 'teams',
      positionId: crypto.randomUUID(),
      returnTo: { type: 'overview', ...period },
    } as const;

    expect(plannerView(params(links.planLink(position)))).toStrictEqual({ ...position, filterId });
  });

  it('discards repeated, malformed and private fields when restoring filters', () => {
    const decoded = overviewView({
      series: ['a', 'b'],
      season: 'two\nlines',
      filter: [filterId, filterId],
      returnTo: '//example.test',
      notes: 'private',
    });

    expect(overviewPath(root, decoded)).toBe(`${root}/overview`);
    expect(overviewView({ series: '  Hope  ' }).series).toBeUndefined();
  });
});

const menu = (options: {
  offered: string[];
  enabledIds: string[];
  read: boolean;
  create?: boolean;
  history?: boolean;
  schedule?: boolean;
  teams?: boolean;
  songs?: boolean;
}) => {
  const catalog = createAppCatalog({ installed: [plannerApp, songsApp], offered: options.offered });
  const apps = resolveEnabledApps({ catalog, enabledIds: options.enabledIds });
  return resolveDashboardApps({
    apps,
    navigationFor,
    canAccessPublicApp: () => false,
    permissions: options.read
      ? {
          'planner.plans': ['read'],
          ...(options.create ? { 'planner.creation': ['write'] } : {}),
          ...(options.history ? { 'planner.history': ['read'] } : {}),
          ...(options.songs ? { 'songs.library': ['read'] } : {}),
          ...(options.teams ? { 'planner.teams': ['write'] } : {}),
          ...(options.schedule ? { 'planner.scheduling': ['read'] } : {}),
        }
      : {},
  });
};

describe('Planner navigation', () => {
  it('requires an offer, a church activation and a read grant without requiring Songs', () => {
    const active = { offered: ['planner'], enabledIds: ['planner'], read: true };

    expect(menu(active)[0]?.sections.map((entry) => entry.path)).toStrictEqual([
      '/planner',
      '/planner/overview',
      '/planner/my-schedule',
      '/planner/service-types',
    ]);
    expect(menu({ ...active, create: true })[0]?.sections.map((entry) => entry.path)).toStrictEqual(
      [
        '/planner',
        '/planner/overview',
        '/planner/my-schedule',
        '/planner/templates',
        '/planner/service-types',
      ],
    );
    expect(menu({ ...active, offered: [] })).toStrictEqual([]);
    expect(menu({ ...active, enabledIds: [] })).toStrictEqual([]);
    expect(menu({ ...active, read: false })).toStrictEqual([]);
  });

  it('shows ministry management only with explicit team and scheduling grants', () => {
    const grant = {
      offered: ['planner'],
      enabledIds: ['planner'],
      read: true,
      schedule: true,
      teams: true,
    };
    const paths = (options: typeof grant) => menu(options)[0]?.sections.map((entry) => entry.path);

    expect(paths(grant)).toContain('/planner/teams');
    expect(paths({ ...grant, schedule: false })).not.toContain('/planner/teams');
    expect(paths({ ...grant, teams: false })).not.toContain('/planner/teams');
  });

  it('requires history access and an enabled readable library', () => {
    const apps = ['planner', 'songs'];
    const options = {
      offered: apps,
      enabledIds: apps,
      read: true,
      history: true,
      songs: true,
    };
    const sections = (changes: Partial<typeof options>) =>
      menu({ ...options, ...changes })
        .find((app) => app.id === 'planner')
        ?.sections.map((entry) => entry.path);

    expect(sections({})).toContain('/planner/music-history');
    expect(sections({ history: false })).not.toContain('/planner/music-history');
    expect(sections({ songs: false })).not.toContain('/planner/music-history');
    expect(sections({ enabledIds: ['planner'] })).not.toContain('/planner/music-history');
  });

  it('requires scheduling access for unfilled positions', () => {
    const active = { offered: ['planner'], enabledIds: ['planner'], read: true };

    expect(menu({ ...active, schedule: true })[0]?.sections.map((entry) => entry.path)).toContain(
      '/planner/openings',
    );
    expect(menu(active)[0]?.sections.map((entry) => entry.path)).not.toContain('/planner/openings');
  });
});

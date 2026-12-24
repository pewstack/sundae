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
    search: 'Eau & lumière',
    month: '2027-05',
    day: '2027-05-09',
    groupId: serviceTypeId,
    focusPlanId: plan,
  } as const;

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

  it('retains the approved Music panel and service without staffing targets', () => {
    const view = { ...index, plan, serviceId, panel: 'music', itemId, published: true } as const;
    const url = plannerPath(path, { ...view, positionId });
    expect(plannerViewSchema.parse(plannerView(params(url)))).toStrictEqual(view);
    expect(plannerPath(path, { ...view, panel: 'teams', positionId })).not.toMatch(
      /teams|position|item/u,
    );
    const published = plannerView({ plan, panel: 'teams', position: positionId, published: '1' });
    expect(published).toStrictEqual({
      tab: 'upcoming',
      page: 0,
      plan,
      published: true,
    });
  });

  it('preserves Overview filters on a link to a specific position', () => {
    const returnTo = {
      type: 'overview',
      from: '2027-05-01',
      to: '2027-05-28',
      compare: true,
      serviceTypeId,
      series: 'Living water',
      season: 'Pâques & Pentecôte',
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
    const url = plannerPath(path, { ...view, itemId });
    const restored = plannerView(params(url));
    expect(plannerViewSchema.parse(restored)).toStrictEqual(view);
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

  it('trims title searches and accepts leap days', () => {
    const view = plannerView({ q: '  Eau vive ', day: '2028-02-29', month: '2028-02' });
    expect(view).toMatchObject({ search: 'Eau vive', day: '2028-02-29', month: '2028-02' });
  });

  it.each([
    { panel: 'order', itemId },
    { plan, panel: 'teams', positionId, published: true },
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
    { returnTo: 'overview', from: '2027-05-01', to: '2027-05-28', series: ['a', 'b'] },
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

  it('keeps the approved source on a localized member link', () => {
    const view = plannerView({ plan: 'sunday', published: '1', version: '3' });
    expect(view.published).toBeTruthy();
    expect(plannerPath(path, view)).toBe(`${path}?plan=sunday&published=1`);
  });

  it('scopes a published service selection to its plan', () => {
    const service = crypto.randomUUID();
    const view = plannerView({ plan: 'sunday', service, published: '1' });
    expect(view.serviceId).toBe(service);
    expect(plannerPath(path, view)).toBe(`${path}?plan=sunday&service=${service}&published=1`);
    expect(plannerPath(path, { ...view, plan: undefined })).toBe(`${path}?published=1`);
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
  const view = { ...period, compare: true, series: 'Living water', season: 'Pâques & Pentecôte' };
  const links = overviewLinks(root, { overview, view });

  it('keeps display filters when paging and clears them on explicit reset', () => {
    const next = { from: '2027-05-29', to: '2027-06-25' };
    const path = links.periodPath(next, false);
    expect(path.split('?')[0]).toBe(`${root}/overview`);
    expect(params(path)).toStrictEqual({ ...next, series: view.series, season: view.season });
    expect(params(links.periodPath(next, false, {}))).toStrictEqual(next);
    expect(params(links.periodPath(next, true, { season: 'Advent' }))).toStrictEqual({
      ...next,
      compare: '1',
      season: 'Advent',
    });
  });

  it('returns to the selected column and clears it on a period change', () => {
    const column = crypto.randomUUID();
    const selected = overviewView(params(links.columnPath(column)));
    expect(selected).toStrictEqual({ ...view, column });
    const page = overviewLinks(root, { overview, view: selected });
    const detail = plannerView(params(page.planLink({ tab: 'past', page: 0, plan: column })));
    expect(detail.returnTo).toStrictEqual({ type: 'overview', ...selected });
    expect(params(page.periodPath(period, true))).not.toHaveProperty('column');
    expect(overviewView({ column: 'bad' })).not.toHaveProperty('column');
  });

  it('restores a localized Overview with all comparison filters', () => {
    const url = overviewPath(root, view);
    expect(url.split('?')[0]).toBe(`${root}/overview`);
    expect(params(url)).toStrictEqual({
      from: period.from,
      to: period.to,
      compare: '1',
      type: period.serviceTypeId,
      series: view.series,
      season: view.season,
    });
    expect(overviewView(params(url))).toStrictEqual(view);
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
    expect(detail).toStrictEqual({ ...item, returnTo: { type: 'overview', ...view } });
    const position = {
      ...target,
      panel: 'teams',
      positionId: crypto.randomUUID(),
      returnTo: { type: 'overview', ...period, season: 'Easter' },
    } as const;
    expect(plannerView(params(links.planLink(position)))).toStrictEqual(position);
  });

  it('discards repeated, malformed and private fields when restoring filters', () => {
    const decoded = overviewView({
      series: ['a', 'b'],
      season: 'two\nlines',
      returnTo: '//example.test',
      notes: 'private',
    });
    expect(overviewPath(root, decoded)).toBe(`${root}/overview`);
    expect(overviewView({ series: '  Hope  ' }).series).toBe('Hope');
  });
});

const menu = (options: {
  offered: string[];
  enabledIds: string[];
  read: boolean;
  write?: boolean;
  schedule?: boolean;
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
          'planner.plans': options.write ? ['read', 'write'] : ['read'],
          ...(options.songs ? { 'songs.library': ['read'] } : {}),
          ...(options.schedule ? { 'planner.scheduling': ['write'] } : {}),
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
    expect(menu({ ...active, write: true })[0]?.sections.map((entry) => entry.path)).toStrictEqual([
      '/planner',
      '/planner/overview',
      '/planner/my-schedule',
      '/planner/templates',
      '/planner/service-types',
    ]);
    expect(menu({ ...active, offered: [] })).toStrictEqual([]);
    expect(menu({ ...active, enabledIds: [] })).toStrictEqual([]);
    expect(menu({ ...active, read: false })).toStrictEqual([]);
  });

  it('shows music history only to editors with an enabled library and read permission', () => {
    const apps = ['planner', 'songs'];
    const options = { offered: apps, enabledIds: apps, read: true, write: true, songs: true };
    const sections = (changes: Partial<typeof options>) =>
      menu({ ...options, ...changes })
        .find((app) => app.id === 'planner')
        ?.sections.map((entry) => entry.path);
    expect(sections({})).toContain('/planner/music-history');
    expect(sections({ write: false })).not.toContain('/planner/music-history');
    expect(sections({ songs: false })).not.toContain('/planner/music-history');
    expect(sections({ enabledIds: ['planner'] })).not.toContain('/planner/music-history');
  });

  it('limits unfilled positions to coordinators with draft access', () => {
    const active = { offered: ['planner'], enabledIds: ['planner'], read: true };
    expect(
      menu({ ...active, write: true, schedule: true })[0]?.sections.map((entry) => entry.path),
    ).toContain('/planner/openings');
    expect(
      menu({ ...active, schedule: true })[0]?.sections.map((entry) => entry.path),
    ).not.toContain('/planner/openings');
  });
});

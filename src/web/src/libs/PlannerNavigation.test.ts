import { plannerApp } from '@sundae/app-planner/definition';
import { songsApp } from '@sundae/app-songs/definition';
import { createAppCatalog, resolveEnabledApps } from '@sundae/libs/registry';
import { describe, expect, it } from 'vitest';
import { navigationFor } from './Apps';
import { resolveDashboardApps } from './DashboardNavigation';
import { plannerPath, plannerView } from './PlannerNavigation';

describe(plannerPath, () => {
  const path = '/fr/acme/north/planner';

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
    expect(
      plannerView(Object.fromEntries(new URL(url, 'https://example.test').searchParams)),
    ).toStrictEqual({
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

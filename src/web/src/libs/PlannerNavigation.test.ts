import { plannerApp } from '@sundae/app-planner/definition';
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
}) => {
  const catalog = createAppCatalog({ installed: [plannerApp], offered: options.offered });
  const apps = resolveEnabledApps({ catalog, enabledIds: options.enabledIds });
  return resolveDashboardApps({
    apps,
    navigationFor,
    canAccessPublicApp: () => false,
    permissions: options.read
      ? {
          'planner.plans': options.write ? ['read', 'write'] : ['read'],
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

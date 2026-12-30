import { plannerApp } from '@sundae/app-planner/definition';
import { songsApp } from '@sundae/app-songs/definition';
import { resolveEnabledApps } from '@sundae/libs/registry';
import { describe, expect, it, vi } from 'vitest';
import { appCatalog, churchAppPaths, navigationFor } from './Apps';

// A previous deployment enabled Songs in this church before the operator removed it.
vi.mock(import('@sundae/config'), async (load) => {
  const { sundaeConfig } = await load();
  return {
    sundaeConfig: { ...sundaeConfig, settings: { ...sundaeConfig.settings, apps: ['counter'] } },
  };
});

describe('Deployment without Songs', () => {
  it('ignores a saved church grant and hides both destinations', () => {
    const apps = resolveEnabledApps({ catalog: appCatalog, enabledIds: ['counter', songsApp.id] });

    expect(apps.map((app) => app.id)).toContain('counter');
    expect(apps).not.toContain(songsApp);
    expect(appCatalog.offers(songsApp.id)).toBeFalsy();
    expect(appCatalog.fullPermissions).not.toHaveProperty([songsApp.permissions[0].key]);
    expect(navigationFor({ appId: songsApp.id, canAccessApp: appCatalog.offers })).toBeNull();
  });

  it('keeps unavailable member links separate from public and organization pages', () => {
    expect(churchAppPaths).toStrictEqual(
      expect.arrayContaining(['/planner', '/planner/service-types']),
    );
    expect(churchAppPaths).toContain('/songs');
    expect(churchAppPaths).toContain('/songs/collections');
    expect(churchAppPaths).not.toContain('/counter');
    expect(churchAppPaths).not.toContain('/churches');
  });
});

describe('Deployment without Planner', () => {
  it('ignores a saved church grant and hides Planner permissions and navigation', () => {
    const apps = resolveEnabledApps({ catalog: appCatalog, enabledIds: [plannerApp.id] });

    expect(apps).not.toContain(plannerApp);
    expect(appCatalog.offers(plannerApp.id)).toBeFalsy();
    expect(appCatalog.fullPermissions).not.toHaveProperty(['planner.serviceTypes']);
    expect(appCatalog.fullPermissions).not.toHaveProperty(['planner.plans']);
    expect(navigationFor({ appId: plannerApp.id, canAccessApp: appCatalog.offers })).toBeNull();
  });
});

describe('Planner navigation', () => {
  it.each([
    ['planner.serviceTypes', '/planner/service-types'],
    ['planner.plans', '/planner'],
  ])('opens the permitted section for %s alone', (permission, path) => {
    const menu = navigationFor({
      appId: plannerApp.id,
      canAccessApp: (id) => id === plannerApp.id,
      hasPermission: (_, key) => key === permission,
    });

    expect(menu?.path).toBe(path);
    expect(menu?.sections.map((section) => section.path)).toStrictEqual([path]);
  });
});

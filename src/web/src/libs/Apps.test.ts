import { counterApp } from '@sundae/app-counter/definition';
import { plannerApp } from '@sundae/app-planner/definition';
import { songsApp } from '@sundae/app-songs/definition';
import { sundaeConfig } from '@sundae/config';
import { resolveEnabledApps } from '@sundae/libs/registry';
import { afterEach, describe, expect, it, vi } from 'vitest';

async function deployment(apps: string[]) {
  vi.doMock(import('@sundae/config'), () => ({
    sundaeConfig: { ...sundaeConfig, settings: { allowSignup: true, apps } },
  }));
  return await import('./Apps');
}

describe('Deployment catalog', () => {
  afterEach(() => {
    vi.doUnmock(import('@sundae/config'));
    vi.resetModules();
  });

  it.each([
    { offered: counterApp.id, missing: songsApp },
    { offered: plannerApp.id, missing: songsApp },
    { offered: songsApp.id, missing: plannerApp },
  ])('ignores a saved $missing.id grant with only $offered', async ({ offered, missing }) => {
    const { appCatalog, navigationFor } = await deployment([offered]);
    const apps = resolveEnabledApps({ catalog: appCatalog, enabledIds: [offered, missing.id] });
    const ids = apps.map((app) => app.id);

    expect(ids).toContain(offered);
    expect(ids).not.toContain(missing.id);
    expect(appCatalog.offers(missing.id)).toBeFalsy();
    expect(appCatalog.fullPermissions).not.toHaveProperty([missing.permissions[0].key]);
    expect(navigationFor({ appId: missing.id, canAccessApp: appCatalog.offers })).toBeNull();
  });

  it('keeps unavailable member links separate from public and organization pages', async () => {
    const { churchAppPaths } = await deployment([]);

    expect(churchAppPaths).toContain('/songs');
    expect(churchAppPaths).toContain('/songs/collections');
    expect(churchAppPaths).toContain('/planner');
    expect(churchAppPaths).not.toContain('/counter');
    expect(churchAppPaths).not.toContain('/churches');
  });
});

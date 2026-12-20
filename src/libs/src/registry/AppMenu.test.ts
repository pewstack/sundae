import { describe, expect, it } from 'vitest';
import type { AppDefinition } from './AppDefinition';
import type { AppMenuManifest } from './AppMenu';
import { createNavigationResolver } from './AppMenu';

const services = {
  id: 'services',
  nameTransKey: 'Services.name',
  descriptionTransKey: 'Services.description',
  appearance: { icon: 'calendar', palette: 'blue' },
} as const satisfies AppDefinition;

const scheduling = {
  id: 'scheduling',
  nameTransKey: 'Scheduling.name',
  descriptionTransKey: 'Scheduling.description',
  appearance: { icon: 'users', palette: 'green' },
  permissions: [
    {
      key: 'scheduling.manage',
      actions: ['read', 'write'],
      titleTransKey: 'Scheduling.permissions.manage',
      descrTransKey: 'Scheduling.permissions.manage_description',
    },
  ],
} as const satisfies AppDefinition;

const songs = {
  id: 'songs',
  nameTransKey: 'Songs.name',
  descriptionTransKey: 'Songs.description',
} as const satisfies AppDefinition;

const apps = [services, scheduling, songs];

const volunteers = {
  id: 'volunteers',
  appId: 'scheduling',
  labelTransKey: 'Scheduling.volunteers',
  path: '/services/volunteers',
  icon: 'users',
  permission: 'scheduling.manage',
} as const;

const menus = {
  services: {
    path: '/services',
    sections: [
      { id: 'plans', appId: 'services', labelTransKey: 'Services.plans', path: '/services' },
      {
        id: 'templates',
        appId: 'services',
        labelTransKey: 'Services.templates',
        path: '/services/templates',
      },
      volunteers,
    ],
  },
  scheduling: { path: '/scheduling' },
} as const satisfies Record<string, AppMenuManifest<string>>;

const access = { appId: services.id, canAccessApp: () => true };
const granted = { ...access, hasPermission: () => true };

describe(createNavigationResolver, () => {
  it('lists declared sections in order using the host appearance', () => {
    const navigationFor = createNavigationResolver({ apps, menus });

    const menu = navigationFor(granted);

    expect(menu?.nameTransKey).toBe('Services.name');
    expect(menu?.appearance).toStrictEqual(services.appearance);
    expect(menu?.sections.map((section) => section.id)).toStrictEqual([
      'plans',
      'templates',
      'volunteers',
    ]);
  });

  it('lists a destination owned by another app inside the host menu', () => {
    const navigationFor = createNavigationResolver({ apps, menus });

    expect(navigationFor(granted)?.sections.at(-1)).toMatchObject(volunteers);
  });

  it('hides a destination whose owner the caller cannot reach', () => {
    const navigationFor = createNavigationResolver({ apps, menus });

    const menu = navigationFor({
      ...granted,
      canAccessApp: (id) => id === services.id,
    });

    expect(menu?.sections.map((section) => section.id)).toStrictEqual(['plans', 'templates']);
  });

  it('filters protected sections by owner and permission on each request', () => {
    const navigationFor = createNavigationResolver({ apps, menus });

    const owner = navigationFor({
      ...access,
      hasPermission: (id, permission) => id === scheduling.id && permission === 'scheduling.manage',
    });
    const host = navigationFor({ ...access, hasPermission: (id) => id === services.id });

    expect(owner?.sections).toHaveLength(3);
    expect(host?.sections).toHaveLength(2);
    expect(navigationFor(access)?.sections).toHaveLength(2);
  });

  it('uses the manifest path when the menu declares no sections', () => {
    const navigationFor = createNavigationResolver({
      apps,
      menus: { scheduling: { path: '/scheduling/' } },
    });

    expect(navigationFor({ ...access, appId: scheduling.id })?.sections).toStrictEqual([
      {
        id: 'scheduling',
        appId: 'scheduling',
        labelTransKey: 'Scheduling.name',
        path: '/scheduling',
        icon: 'users',
      },
    ]);
  });

  it('uses the first visible section when the landing section is restricted', () => {
    const navigationFor = createNavigationResolver({
      apps,
      menus: { services: { ...menus.services, path: `${volunteers.path}/` } },
    });

    expect(navigationFor(granted)?.path).toBe(volunteers.path);
    expect(navigationFor(access)?.path).toBe('/services');
  });

  it('drops a menu whose only landing section is restricted', () => {
    const navigationFor = createNavigationResolver({
      apps,
      menus: { services: { path: volunteers.path, sections: [volunteers] } },
    });

    expect(navigationFor(access)).toBeNull();
  });

  it('normalizes trailing slashes while preserving the root', () => {
    const navigationFor = createNavigationResolver({
      apps,
      menus: {
        services: {
          path: '/',
          sections: [
            { id: 'home', appId: 'services', labelTransKey: 'Services.home', path: '/' },
            { id: 'plans', appId: 'services', labelTransKey: 'Services.plans', path: '/services/' },
          ],
        },
      },
    });

    expect(navigationFor(access)?.sections.map((section) => section.path)).toStrictEqual([
      '/',
      '/services',
    ]);
  });

  it('returns null when the caller cannot reach the host', () => {
    const navigationFor = createNavigationResolver({ apps, menus });

    expect(navigationFor({ ...granted, canAccessApp: () => false })).toBeNull();
  });

  it('returns null for an app this client mounts no menu for', () => {
    const navigationFor = createNavigationResolver({ apps, menus });

    expect(navigationFor({ ...granted, appId: songs.id })).toBeNull();
  });

  it('leaves the original manifest unchanged', () => {
    createNavigationResolver({ apps, menus });

    expect(volunteers.path).toBe('/services/volunteers');
  });

  describe('build-time validation', () => {
    it('rejects a menu no installed app hosts', () => {
      expect(() =>
        createNavigationResolver({ apps, menus: { publishing: { path: '/publishing' } } }),
      ).toThrow('No installed app package provides the menu host: publishing');
    });

    it('rejects a section owned by an unknown app', () => {
      expect(() =>
        createNavigationResolver({
          apps,
          menus: {
            services: {
              path: '/services',
              sections: [{ ...volunteers, appId: 'publishing', permission: undefined }],
            },
          },
        }),
      ).toThrow('Unknown app in the "services" menu: publishing');
    });

    it('rejects a permission its owner never declared', () => {
      expect(() =>
        createNavigationResolver({
          apps: [services, { ...scheduling, permissions: [] }, songs],
          menus,
        }),
      ).toThrow('Undeclared permission in "scheduling": scheduling.manage');
    });

    it.each([{ id: 'plans' }, { path: '/services/templates' }, { path: '/services/' }])(
      'rejects a section conflicting with another destination %o',
      (conflict) => {
        expect(() =>
          createNavigationResolver({
            apps,
            menus: {
              services: {
                ...menus.services,
                sections: [...menus.services.sections, { ...volunteers, ...conflict }],
              },
            },
          }),
        ).toThrow('Duplicate navigation ID or path in "services"');
      },
    );
  });
});

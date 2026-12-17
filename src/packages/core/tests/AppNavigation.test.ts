import type { AppDefinition } from '@sundae/core/apps';
import { createAppRegistry } from '@sundae/core/apps';
import { describe, expect, it } from 'vitest';

const services = {
  id: 'services',
  nameKey: 'Services.name',
  descriptionKey: 'Services.description',
  appearance: { icon: 'calendar', accent: 'blue' },
  home: {
    path: '/services',
    sections: [
      { id: 'plans', labelKey: 'Services.plans', path: '/services' },
      { id: 'templates', labelKey: 'Services.templates', path: '/services/templates' },
    ],
  },
  extensionPoints: ['services.navigation'],
} as const satisfies AppDefinition;

const schedule = {
  type: 'navigation',
  target: 'services.navigation',
  id: 'scheduling.schedule',
  labelKey: 'Scheduling.schedule',
  path: '/services/schedule',
  icon: 'calendar',
} as const;

const scheduling = {
  id: 'scheduling',
  nameKey: 'Scheduling.name',
  descriptionKey: 'Scheduling.description',
  depends_on: ['services'],
  permissions: [
    {
      key: 'scheduling.manage',
      title: 'Scheduling.permissions.manage',
      descr: 'Scheduling.permissions.manage_description',
    },
  ],
  contributes: [
    schedule,
    {
      ...schedule,
      id: 'scheduling.volunteers',
      labelKey: 'Scheduling.volunteers',
      path: '/services/volunteers',
      permission: 'scheduling.manage',
      icon: 'users',
    },
  ],
} as const satisfies AppDefinition;

const songs = {
  id: 'songs',
  nameKey: 'Songs.name',
  descriptionKey: 'Songs.description',
  home: { path: '/songs' },
  appearance: { icon: 'music', accent: 'violet' },
  contributes: [
    { target: 'services.plan.songPicker', id: 'songs.libraryPicker' },
    {
      ...schedule,
      id: 'songs.sets',
      labelKey: 'Songs.sets',
      path: '/services/sets',
      icon: 'music',
    },
  ],
} as const satisfies AppDefinition;

const access = { appId: services.id, canAccessApp: () => true };

describe('AppRegistry.navigationFor', () => {
  it('appends links in installation and declaration order using the host accent', () => {
    const registry = createAppRegistry({
      installed: [scheduling, services, songs],
      enabled: ['songs', 'services', 'scheduling'],
    });

    const menu = registry.navigationFor({ ...access, hasPermission: () => true });

    expect(menu?.accent).toBe('blue');
    expect(menu?.sections.map((section) => section.id)).toStrictEqual([
      'plans',
      'templates',
      'scheduling.schedule',
      'scheduling.volunteers',
      'songs.sets',
    ]);
    expect(menu?.sections[2]).toMatchObject({ ...schedule, ownerId: scheduling.id });
    expect(registry.navigationFor({ ...access, appId: scheduling.id })).toBeNull();
    expect(registry.navigationFor({ ...access, appId: songs.id })?.sections).toHaveLength(1);
  });

  it('uses the home link when the host declares no sections', () => {
    const host = { ...services, home: { path: '/services/' } };
    const registry = createAppRegistry({ installed: [host, songs] });

    expect(registry.navigationFor(access)?.sections.map((section) => section.path)).toStrictEqual([
      '/services',
      '/services/sets',
    ]);
  });

  it('normalizes native and contributed paths while preserving the root', () => {
    const host = {
      ...services,
      home: {
        path: '/',
        sections: [
          { id: 'home', labelKey: 'Services.home', path: '/' },
          { id: 'plans', labelKey: 'Services.plans', path: '/services/' },
        ],
      },
    };
    const link = { ...schedule, path: '/services/schedule/' };
    const extension = { ...scheduling, contributes: [link] } as const;
    const registry = createAppRegistry({ installed: [host, extension] });

    expect(registry.navigationFor(access)?.sections.map((section) => section.path)).toStrictEqual([
      '/',
      '/services',
      '/services/schedule',
    ]);
    expect(link.path).toBe('/services/schedule/');
  });

  it('ignores contributions without an explicit matching extension point', () => {
    const host = { ...services, extensionPoints: ['services.actions'] };
    const registry = createAppRegistry({ installed: [host, songs] });

    expect(registry.navigationFor(access)?.sections).toHaveLength(2);
  });

  it('omits a disabled contributor and leaves the original definition unchanged', () => {
    const installed = [services, scheduling];
    const registry = createAppRegistry({ installed, enabled: ['services'] });

    expect(registry.navigationFor(access)?.sections).toHaveLength(2);
    expect(services.home.sections).toHaveLength(2);
  });

  it('leaves the contributor available when its optional host is disabled', () => {
    const registry = createAppRegistry({ installed: [services, songs], enabled: ['songs'] });

    expect(registry.navigationFor(access)).toBeNull();
    expect(registry.navigationFor({ ...access, appId: songs.id })?.accent).toBe('violet');
  });

  it('requires access to the host and the contributor independently', () => {
    const registry = createAppRegistry({ installed: [services, scheduling] });
    const onlyHost = registry.navigationFor({
      ...access,
      canAccessApp: (id) => id === services.id,
      hasPermission: () => true,
    });

    expect(onlyHost?.sections).toHaveLength(2);
    expect(
      registry.navigationFor({ ...access, canAccessApp: (id) => id === scheduling.id }),
    ).toBeNull();
  });

  it('filters protected links by owner and permission on each request', () => {
    const registry = createAppRegistry({ installed: [services, scheduling] });
    const granted = registry.navigationFor({
      ...access,
      hasPermission: (id, permission) => id === scheduling.id && permission === 'scheduling.manage',
    });
    const denied = registry.navigationFor({
      ...access,
      hasPermission: (id) => id === services.id,
    });

    expect(granted?.sections).toHaveLength(4);
    expect(denied?.sections).toHaveLength(3);
    expect(registry.navigationFor(access)?.sections).toHaveLength(3);
  });

  it('rejects a contributed link whose permission belongs only to the host', () => {
    const host = { ...services, permissions: scheduling.permissions };
    const extension = { ...scheduling, permissions: [] };

    expect(() => createAppRegistry({ installed: [host, extension] })).toThrow(
      'Undeclared permission in "scheduling": scheduling.manage',
    );
  });

  it.each([{ id: 'plans' }, { path: '/services/templates' }, { path: '/services/' }])(
    'rejects a link conflicting with a native destination %o',
    (conflict) => {
      const extension = { ...scheduling, contributes: [{ ...schedule, ...conflict }] } as const;

      expect(() => createAppRegistry({ installed: [services, extension] })).toThrow(
        'Duplicate navigation ID or path in "services"',
      );
    },
  );
});

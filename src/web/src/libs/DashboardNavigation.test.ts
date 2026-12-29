import type { AppDefinition, PermissionSet } from '@sundae/libs/registry';
import { createNavigationResolver } from '@sundae/libs/registry';
import { describe, expect, it } from 'vitest';
import {
  activeDestination,
  churchLanding,
  dashboardView,
  resolveDashboardApps,
  settingsSections,
} from './DashboardNavigation';

const services = {
  id: 'services',
  nameTransKey: 'Services.name',
  descriptionTransKey: 'Services.description',
  appearance: { icon: 'calendar', accent: 'green' },
};
const songs = {
  id: 'songs',
  nameTransKey: 'Songs.name',
  descriptionTransKey: 'Songs.description',
  permissions: ['songs.library', 'songs.charts'].map((key) => ({
    key,
    actions: ['read', 'write'] as const,
    titleTransKey: key,
    descrTransKey: key,
  })),
};
const apps: AppDefinition[] = [
  { ...services, id: 'users', required: true },
  { ...services, id: 'counter' },
  services,
  songs,
  { ...services, id: 'unmounted' },
];
const navigationFor = createNavigationResolver({
  apps,
  menus: {
    users: { path: '/account' },
    counter: { path: '/counter' },
    services: {
      path: '/services/',
      sections: [
        {
          id: 'charts',
          appId: 'songs',
          path: '/services/charts',
          labelTransKey: 'Songs.charts',
          permission: 'songs.charts',
        },
        {
          id: 'plans',
          appId: 'services',
          path: '/services',
          labelTransKey: 'Services.plans',
        },
        {
          id: 'schedule',
          appId: 'services',
          path: '/services/schedule',
          labelTransKey: 'Services.schedule',
        },
      ],
    },
    songs: {
      path: '/songs/',
      sections: [
        {
          id: 'library',
          appId: 'songs',
          path: '/songs',
          labelTransKey: 'Songs.library',
          permission: 'songs.library',
        },
        {
          id: 'charts',
          appId: 'songs',
          path: '/songs/charts',
          labelTransKey: 'Songs.charts',
          permission: 'songs.charts',
        },
      ],
    },
  },
});

function resolve(permissions: PermissionSet, enabled = apps) {
  return resolveDashboardApps({
    apps: enabled,
    permissions,
    navigationFor,
    canAccessPublicApp: (id) => id === 'counter',
  });
}

describe(resolveDashboardApps, () => {
  it('omits public, required, unmounted and unreadable apps', () => {
    expect(resolve({ 'songs.library': ['write'] }).map((app) => app.id)).toStrictEqual([
      'services',
    ]);
    expect(resolve({}, [])).toStrictEqual([]);
  });

  it('orders host sections before permitted cross-app sections', () => {
    const menu = resolve({ 'songs.charts': ['read'] });

    expect(menu.map((app) => app.id)).toStrictEqual(['services', 'songs']);
    expect(menu[0]).toMatchObject({ appearance: services.appearance, path: '/services' });
    expect(menu[0]?.sections.map((section) => section.id)).toStrictEqual([
      'plans',
      'schedule',
      'charts',
    ]);
    expect(menu[1]?.path).toBe('/songs/charts');
  });

  it('checks enabled owners and individual read grants independently', () => {
    const limited = resolve({ 'songs.library': ['read'], 'songs.charts': ['write'] });
    const disabled = resolve({ 'songs.charts': ['read'] }, [services]);
    for (const menu of [limited, disabled]) {
      expect(menu[0]?.sections.map((section) => section.id)).toStrictEqual(['plans', 'schedule']);
    }

    expect(limited[1]?.sections).toHaveLength(1);
    expect(disabled).toHaveLength(1);
  });
});

describe(churchLanding, () => {
  it('keeps an accessible app and names none after access changes', () => {
    expect(churchLanding(resolve({ 'songs.charts': ['read'] }), 'songs')).toBe('/songs/charts');
    expect(churchLanding(resolve({}), 'songs')).toBeUndefined();
  });
});

describe(activeDestination, () => {
  it('matches nested records on segment boundaries', () => {
    const items = [
      { name: 'Root', path: '/acme/north' },
      { name: 'Songs', path: '/acme/north/songs' },
    ];

    expect(activeDestination(items, '/acme/north/songs/42/')?.name).toBe('Songs');
    expect(activeDestination(items, '/acme/north/songs-extra')?.name).toBe('Root');
    expect(activeDestination(items, '/other')).toBeUndefined();
  });
});

describe(settingsSections, () => {
  it('flattens every group’s sections in order', () => {
    const settings = {
      id: 'settings',
      path: '/acme',
      name: 'Settings',
      groups: [
        {
          id: 'organization',
          name: 'Organization',
          accent: 'blue',
          sections: [{ name: 'Users', path: '/acme/users', pinId: '/users' }],
        },
        {
          id: 'account',
          name: 'Account',
          accent: 'green',
          sections: [
            { name: 'Profile', path: '/account', pinId: '/account' },
            { name: 'Security', path: '/account/security', pinId: '/account/security' },
          ],
        },
      ],
    };

    expect(settingsSections(settings).map((section) => section.name)).toStrictEqual([
      'Users',
      'Profile',
      'Security',
    ]);
  });
});

describe(dashboardView, () => {
  const library = { id: 'songs', name: 'Songs', path: '/acme/north/songs', sections: [] };
  const planner = {
    id: 'services',
    name: 'Services',
    path: '/acme/north/services',
    sections: [],
  };
  const directory = {
    id: 'people',
    name: 'People',
    path: '/acme/north/people',
    sections: [{ name: 'Visitors', path: '/acme/north/visitors', pinId: '/visitors' }],
  };
  const chat = { id: 'chat', name: 'Chat', path: '/acme/north/chat', sections: [] };
  const running = [library, planner, directory, chat] as const;
  const view = (pathname: string) => dashboardView({ apps: running, pathname });

  it('keeps the active app visible without changing the catalog order', () => {
    expect(view('/acme/north/visitors/42')).toMatchObject({
      mode: 'workspace',
      app: directory,
      shortcuts: [library, planner, directory],
    });
    expect(view('/acme/north/services')).toMatchObject({
      mode: 'workspace',
      shortcuts: [library, planner, directory],
    });
    expect(view('/acme/north/chat')).toMatchObject({ app: chat });
  });

  it('leaves the organization path and every church without apps to settings', () => {
    for (const pathname of ['/acme', '/acme/churches', '/acme/users/42', '/account']) {
      expect(view(pathname).mode).toBe('settings');
    }

    expect(dashboardView({ apps: [], pathname: '/acme/north/songs' }).mode).toBe('settings');
    expect(view('/acme/north/songs').mode).toBe('workspace');
  });
});

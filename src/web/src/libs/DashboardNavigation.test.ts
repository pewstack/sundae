import type { AppDefinition, PermissionSet } from '@sundae/libs/registry';
import { createNavigationResolver } from '@sundae/libs/registry';
import { describe, expect, it } from 'vitest';
import {
  activeDestination,
  churchLanding,
  dashboardView,
  resolveDashboardApps,
} from './DashboardNavigation';

const services = {
  id: 'services',
  nameTransKey: 'Services.name',
  descriptionTransKey: 'Services.description',
  appearance: { icon: 'calendar', palette: 'green' },
} as const satisfies AppDefinition;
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
  it('keeps an accessible app and falls back to Organization after access changes', () => {
    expect(churchLanding(resolve({ 'songs.charts': ['read'] }), 'songs')).toBe('/songs/charts');
    expect(churchLanding(resolve({}), 'songs')).toBe('/organization');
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

describe(dashboardView, () => {
  it('keeps the active app visible without changing the catalog order', () => {
    const organization = {
      id: 'organizations',
      name: 'Organization',
      path: '/acme/north',
      sections: [
        { name: 'Churches', path: '/acme/north/churches', pinId: '/churches' },
        { name: 'Users', path: '/acme/north/users', pinId: '/users' },
      ],
    };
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
    const menu = [organization, library, planner, directory] as const;
    const view = dashboardView(menu, '/acme/north/visitors/42');

    expect(dashboardView(menu, '/acme/north/churches').app).toBe(organization);
    expect(dashboardView(menu, '/acme/north/users/42').app).toBe(organization);
    expect(view.app).toBe(directory);
    expect(view.shortcuts).toStrictEqual([organization, library, directory]);
    expect(dashboardView(menu, '/acme/north/services').shortcuts).toStrictEqual([
      organization,
      library,
      planner,
    ]);
  });
});

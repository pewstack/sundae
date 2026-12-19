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
    users: { path: '/dashboard/user-profile' },
    counter: { path: '/counter' },
    services: {
      path: '/dashboard/services/',
      sections: [
        {
          id: 'charts',
          appId: 'songs',
          path: '/dashboard/services/charts',
          labelTransKey: 'Songs.charts',
          permission: 'songs.charts',
        },
        {
          id: 'plans',
          appId: 'services',
          path: '/dashboard/services',
          labelTransKey: 'Services.plans',
        },
        {
          id: 'schedule',
          appId: 'services',
          path: '/dashboard/services/schedule',
          labelTransKey: 'Services.schedule',
        },
      ],
    },
    songs: {
      path: '/dashboard/songs/',
      sections: [
        {
          id: 'library',
          appId: 'songs',
          path: '/dashboard/songs',
          labelTransKey: 'Songs.library',
          permission: 'songs.library',
        },
        {
          id: 'charts',
          appId: 'songs',
          path: '/dashboard/songs/charts',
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
    expect(menu[0]).toMatchObject({ appearance: services.appearance, path: '/dashboard/services' });
    expect(menu[0]?.sections.map((section) => section.id)).toStrictEqual([
      'plans',
      'schedule',
      'charts',
    ]);
    expect(menu[1]?.path).toBe('/dashboard/songs/charts');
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
    expect(churchLanding(resolve({ 'songs.charts': ['read'] }), 'songs')).toBe(
      '/dashboard/songs/charts',
    );
    expect(churchLanding(resolve({}), 'songs')).toBe('/dashboard/organization');
  });
});

describe(activeDestination, () => {
  it('matches nested records on segment boundaries', () => {
    const items = [
      { name: 'Root', path: '/dashboard' },
      { name: 'Songs', path: '/dashboard/songs' },
    ];
    expect(activeDestination(items, '/dashboard/songs/42/')?.name).toBe('Songs');
    expect(activeDestination(items, '/dashboard/songs-extra')?.name).toBe('Root');
    expect(activeDestination(items, '/other')).toBeUndefined();
  });
});

describe(dashboardView, () => {
  it('keeps the active app visible without changing the catalog order', () => {
    const organization = {
      id: 'organizations',
      name: 'Organization',
      path: '/dashboard/organization',
      sections: [
        { name: 'Churches', path: '/dashboard/churches' },
        { name: 'Users', path: '/dashboard/users' },
      ],
    };
    const library = { id: 'songs', name: 'Songs', path: '/dashboard/songs', sections: [] };
    const planner = { id: 'services', name: 'Services', path: '/dashboard/services', sections: [] };
    const directory = {
      id: 'people',
      name: 'People',
      path: '/dashboard/people',
      sections: [{ name: 'Visitors', path: '/dashboard/visitors' }],
    };
    const menu = [organization, library, planner, directory] as const;
    const view = dashboardView(menu, '/dashboard/visitors/42');

    expect(dashboardView(menu, '/dashboard/churches').app).toBe(organization);
    expect(dashboardView(menu, '/dashboard/users/42').app).toBe(organization);
    expect(view.app).toBe(directory);
    expect(view.shortcuts).toStrictEqual([organization, library, directory]);
    expect(dashboardView(menu, '/dashboard/services').shortcuts).toStrictEqual([
      organization,
      library,
      planner,
    ]);
  });
});

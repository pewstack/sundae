import { churchesApp } from '@sundae/app-churches/definition';
import { organizationsApp } from '@sundae/app-organizations/definition';
import { plannerApp } from '@sundae/app-planner/definition';
import { plannerResources } from '@sundae/app-planner/permissions';
import { songsApp } from '@sundae/app-songs/definition';
import type { AppMenuManifest } from '@sundae/libs/registry';

export const accountPath = '/account';

const plannerPath = '/planner';
const plannerSection = {
  appId: plannerApp.id,
  permission: plannerResources.plans,
} as const;

export const plannerHistorySection = {
  ...plannerSection,
  id: 'music-history',
  labelTransKey: 'Planner.music_history',
  path: `${plannerPath}/music-history`,
  icon: 'list-music',
} as const;

export const plannerOpeningsSection = {
  ...plannerSection,
  id: 'openings',
  labelTransKey: 'Planner.openings',
  path: `${plannerPath}/openings`,
  icon: 'users',
} as const;

export const plannerTeamsSection = {
  ...plannerSection,
  id: 'teams',
  labelTransKey: 'Planner.ministries',
  path: `${plannerPath}/teams`,
  icon: 'users',
} as const;

export const plannerTemplatesSection = {
  ...plannerSection,
  id: 'templates',
  labelTransKey: 'Planner.templates',
  path: `${plannerPath}/templates`,
  icon: 'clipboard-check',
} as const;

const songsPath = '/songs';
const songSection = { appId: songsApp.id, permission: songsApp.permissions[0].key } as const;
export const songsCollectionsSection = {
  ...songSection,
  id: 'collections',
  labelTransKey: 'Songs.collections',
  path: `${songsPath}/collections`,
  icon: 'list-music',
} as const;

const organizationPath = '/organization';
export const churchesSection = {
  id: 'churches',
  appId: churchesApp.id,
  labelTransKey: churchesApp.nameTransKey,
  path: '/churches',
  icon: churchesApp.appearance.icon,
} as const;

export const organizationRolesSection = {
  id: 'permissions',
  appId: organizationsApp.id,
  labelTransKey: 'Organization.roles_heading',
  path: '/permissions',
  icon: 'shield',
  permission: 'organizations.roles',
} as const;

export const organizationUsersSection = {
  id: 'users',
  appId: organizationsApp.id,
  labelTransKey: 'Organization.users',
  path: '/users',
  icon: 'users',
  permission: 'organizations.members',
} as const;

/**
 * Groups organization settings, church management and membership under one tab.
 * The Users package owns personal accounts. Organizations owns membership.
 */
export const appMenus = {
  organizations: {
    path: organizationPath,
    sections: [
      {
        id: 'general',
        appId: organizationsApp.id,
        labelTransKey: 'Organization.general',
        path: organizationPath,
        icon: 'settings',
      },
      churchesSection,
      organizationRolesSection,
      organizationUsersSection,
    ],
  },
  counter: { path: '/counter' },
  planner: {
    path: plannerPath,
    sections: [
      {
        ...plannerSection,
        id: 'services',
        labelTransKey: 'Planner.services',
        path: plannerPath,
        icon: 'calendar',
      },
      {
        ...plannerSection,
        id: 'overview',
        labelTransKey: 'Planner.overview',
        path: `${plannerPath}/overview`,
        icon: 'grid',
      },
      plannerOpeningsSection,
      plannerHistorySection,
      {
        ...plannerSection,
        id: 'my-schedule',
        labelTransKey: 'Planner.my_schedule',
        path: `${plannerPath}/my-schedule`,
        icon: 'calendar',
      },
      plannerTeamsSection,
      plannerTemplatesSection,
      {
        ...plannerSection,
        id: 'service-types',
        labelTransKey: 'Planner.service_types',
        path: `${plannerPath}/service-types`,
        icon: 'grid',
      },
    ],
  },
  songs: {
    path: songsPath,
    sections: [
      {
        ...songSection,
        id: 'library',
        labelTransKey: 'Songs.library',
        path: songsPath,
        icon: 'music',
      },
      songsCollectionsSection,
    ],
  },
} as const satisfies Record<string, AppMenuManifest<string>>;

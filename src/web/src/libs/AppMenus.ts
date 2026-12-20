import { churchesApp } from '@sundae/app-churches/definition';
import { organizationsApp } from '@sundae/app-organizations/definition';
import { songsApp } from '@sundae/app-songs/definition';
import type { AppMenuManifest } from '@sundae/libs/registry';

export const accountPath = '/account';

const songsPath = '/songs';
const songSection = { appId: songsApp.id, permission: songsApp.permissions[0].key } as const;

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
      churchesSection,
      {
        id: 'general',
        appId: organizationsApp.id,
        labelTransKey: 'Organization.general',
        path: organizationPath,
        icon: 'settings',
      },
      organizationRolesSection,
      organizationUsersSection,
    ],
  },
  counter: { path: '/counter' },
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
      {
        ...songSection,
        id: 'setlists',
        labelTransKey: 'Songs.setlists',
        path: `${songsPath}/setlists`,
        icon: 'list-music',
      },
      {
        ...songSection,
        id: 'drafts',
        labelTransKey: 'Songs.drafts',
        path: `${songsPath}/drafts`,
        icon: 'notebook',
      },
    ],
  },
} as const satisfies Record<string, AppMenuManifest<string>>;

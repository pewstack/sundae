import { churchesApp } from '@sundae/app-churches/definition';
import { organizationsApp } from '@sundae/app-organizations/definition';
import type { AppMenuManifest } from '@sundae/libs/registry';

export const accountPath = '/dashboard/user-profile';

const organizationPath = '/dashboard/organization';
export const churchesSection = {
  id: 'churches',
  appId: churchesApp.id,
  labelTransKey: churchesApp.nameTransKey,
  path: '/dashboard/churches',
  icon: churchesApp.appearance.icon,
} as const;

export const organizationRolesSection = {
  id: 'permissions',
  appId: organizationsApp.id,
  labelTransKey: 'Organization.roles_heading',
  path: '/dashboard/permissions',
  icon: 'shield',
  permission: 'organizations.roles',
} as const;

export const organizationUsersSection = {
  id: 'users',
  appId: organizationsApp.id,
  labelTransKey: 'Organization.users',
  path: '/dashboard/users',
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
      {
        id: 'apps',
        appId: organizationsApp.id,
        labelTransKey: 'Organization.apps',
        path: '/dashboard/apps',
        icon: 'grid',
      },
      organizationUsersSection,
      churchesSection,
      organizationRolesSection,
    ],
  },
  counter: { path: '/counter' },
} as const satisfies Record<string, AppMenuManifest<string>>;

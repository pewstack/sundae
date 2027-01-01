import { churchesApp } from '@sundae/app-churches/definition';
import { mcpApp } from '@sundae/app-mcp/definition';
import { organizationsApp } from '@sundae/app-organizations/definition';
import { plannerApp } from '@sundae/app-planner/definition';
import { plannerResources } from '@sundae/app-planner/permissions';
import { songsApp } from '@sundae/app-songs/definition';
import type { AppMenuManifest } from '@sundae/libs/registry';

export const accountPath = '/account';

const plannerPath = '/planner';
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

export const mcpConnectorSection = {
  id: 'mcp',
  appId: mcpApp.id,
  labelTransKey: mcpApp.nameTransKey,
  path: '/mcp',
  icon: mcpApp.appearance.icon,
  permission: 'mcp.connector',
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
      mcpConnectorSection,
    ],
  },
  counter: { path: '/counter' },
  planner: {
    path: plannerPath,
    sections: [
      {
        appId: plannerApp.id,
        permission: plannerResources.plans,
        id: 'services',
        labelTransKey: 'Planner.services',
        path: plannerPath,
        icon: plannerApp.appearance.icon,
      },
      {
        appId: plannerApp.id,
        permission: plannerResources.serviceTypes,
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

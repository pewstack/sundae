import type { AppPermission } from '@sundae/libs/registry';

/**
 * What this app lets a role do. Every grant in the product names one of these
 * resources and the actions it allows, so a custom role is built from the same
 * vocabulary the built-in roles hold.
 */
export const organizationPermissions = [
  {
    key: 'organizations.settings',
    actions: ['read', 'write'],
    titleTransKey: 'Organization.permissions.settings',
    descrTransKey: 'Organization.permissions.settings_description',
  },
  {
    key: 'organizations.members',
    actions: ['read', 'write'],
    titleTransKey: 'Organization.permissions.members',
    descrTransKey: 'Organization.permissions.members_description',
  },
  {
    key: 'organizations.invitations',
    actions: ['read', 'write'],
    titleTransKey: 'Organization.permissions.invitations',
    descrTransKey: 'Organization.permissions.invitations_description',
  },
  {
    key: 'organizations.roles',
    actions: ['read', 'write'],
    titleTransKey: 'Organization.permissions.roles',
    descrTransKey: 'Organization.permissions.roles_description',
  },
] as const satisfies readonly AppPermission<string>[];

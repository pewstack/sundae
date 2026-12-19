import type { AppPermission } from '@sundae/libs/registry';

/**
 * What this app lets a role do within one church. A church role and an
 * organization role are built from the same vocabulary, so the same editor
 * and the same rule serve both.
 */
export const churchPermissions = [
  {
    key: 'churches.settings',
    actions: ['read', 'write'],
    titleTransKey: 'Churches.permissions.settings',
    descrTransKey: 'Churches.permissions.settings_description',
  },
  {
    key: 'churches.members',
    actions: ['read', 'write'],
    titleTransKey: 'Churches.permissions.members',
    descrTransKey: 'Churches.permissions.members_description',
  },
  {
    key: 'churches.apps',
    actions: ['read', 'write'],
    titleTransKey: 'Churches.permissions.apps',
    descrTransKey: 'Churches.permissions.apps_description',
  },
  {
    key: 'churches.roles',
    actions: ['read', 'write'],
    titleTransKey: 'Churches.permissions.roles',
    descrTransKey: 'Churches.permissions.roles_description',
  },
] as const satisfies readonly AppPermission<string>[];

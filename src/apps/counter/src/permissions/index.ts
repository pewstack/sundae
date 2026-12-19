import type { AppPermission } from '@sundae/libs/registry';

/** What this app lets a role do. One resource, read apart from write. */
export const counterPermissions = [
  {
    key: 'counter.value',
    actions: ['read', 'write'],
    titleTransKey: 'Counter.permissions.value',
    descrTransKey: 'Counter.permissions.value_description',
  },
] as const satisfies readonly AppPermission<string>[];

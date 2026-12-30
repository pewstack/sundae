import type { AppPermission } from '@sundae/libs/registry';

export const plannerPermissions = [
  {
    key: 'planner.serviceTypes',
    actions: ['read', 'write'],
    titleTransKey: 'Planner.permissions.serviceTypes',
    descrTransKey: 'Planner.permissions.serviceTypes_description',
  },
] as const satisfies readonly AppPermission<string>[];

import type { AppPermission } from '@sundae/libs/registry';

export const plannerPermissions = [
  {
    key: 'planner.plans',
    actions: ['read', 'write'],
    titleTransKey: 'Planner.permissions.plans',
    descrTransKey: 'Planner.permissions.plans_description',
  },
] as const satisfies readonly AppPermission<string>[];

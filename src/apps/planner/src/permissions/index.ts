import type { AppPermission } from '@sundae/libs/registry';

export const plannerPermissions = [
  {
    key: 'planner.plans',
    actions: ['read', 'write'],
    titleTransKey: 'Planner.permissions.plans',
    descrTransKey: 'Planner.permissions.plans_description',
  },
  {
    key: 'planner.publication',
    actions: ['write'],
    titleTransKey: 'Planner.permissions.publication',
    descrTransKey: 'Planner.permissions.publication_description',
  },
  {
    key: 'planner.scheduling',
    actions: ['write'],
    titleTransKey: 'Planner.permissions.scheduling',
    descrTransKey: 'Planner.permissions.scheduling_description',
  },
] as const satisfies readonly AppPermission<string>[];

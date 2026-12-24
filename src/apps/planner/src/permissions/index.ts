import type { AppPermission } from '@sundae/libs/registry';

export const plannerResources = {
  plans: 'planner.plans',
  publication: 'planner.publication',
  scheduling: 'planner.scheduling',
} as const;

export const plannerPermissions = [
  {
    key: plannerResources.plans,
    actions: ['read', 'write'],
    titleTransKey: 'Planner.permissions.plans',
    descrTransKey: 'Planner.permissions.plans_description',
  },
  {
    key: plannerResources.publication,
    actions: ['write'],
    titleTransKey: 'Planner.permissions.publication',
    descrTransKey: 'Planner.permissions.publication_description',
  },
  {
    key: plannerResources.scheduling,
    actions: ['write'],
    titleTransKey: 'Planner.permissions.scheduling',
    descrTransKey: 'Planner.permissions.scheduling_description',
  },
] as const satisfies readonly AppPermission<string>[];

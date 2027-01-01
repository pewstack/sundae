import type { AppPermission, PermissionAction, PermissionSet } from '@sundae/libs/registry';

export const plannerResources = {
  plans: 'planner.plans',
  archives: 'planner.archives',
  creation: 'planner.creation',
  serviceTypes: 'planner.serviceTypes',
  status: 'planner.status',
} as const;

type Resource = keyof typeof plannerResources;

function resource<Name extends Resource>(name: Name, actions: readonly PermissionAction[]) {
  return {
    key: plannerResources[name],
    actions,
    titleTransKey: `Planner.permissions.${name}`,
    descrTransKey: `Planner.permissions.${name}_description`,
  } as const;
}

export const plannerPermissions = [
  resource('plans', ['read', 'write']),
  resource('archives', ['read']),
  resource('creation', ['write']),
  resource('serviceTypes', ['read', 'write']),
  resource('status', ['write']),
] as const satisfies readonly AppPermission<string>[];

export function plannerRights(grant: PermissionSet) {
  const read = (key: Resource) => grant[plannerResources[key]]?.includes('read') ?? false;
  const write = (key: Resource) => grant[plannerResources[key]]?.includes('write') ?? false;
  const canReadPlans = read('plans');
  const canReadTypes = read('serviceTypes');
  return {
    canReadTypes,
    canEditTypes: canReadTypes && write('serviceTypes'),
    canReadPlans,
    canCreate: canReadPlans && write('creation'),
    canEdit: canReadPlans && write('plans'),
    canArchive: canReadPlans && write('status'),
    canViewArchives: canReadPlans && read('archives'),
  };
}

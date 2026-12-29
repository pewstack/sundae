import type { AppPermission, PermissionAction, PermissionSet } from '@sundae/libs/registry';

export const plannerResources = {
  plans: 'planner.plans',
  privateNotes: 'planner.privateNotes',
  media: 'planner.media',
  archives: 'planner.archives',
  creation: 'planner.creation',
  order: 'planner.order',
  templates: 'planner.templates',
  serviceTypes: 'planner.serviceTypes',
  status: 'planner.status',
  scheduling: 'planner.scheduling',
  positions: 'planner.positions',
  requests: 'planner.requests',
  teams: 'planner.teams',
  teamAssignments: 'planner.teamAssignments',
  teamRequests: 'planner.teamRequests',
  live: 'planner.live',
  reports: 'planner.reports',
  history: 'planner.history',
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
  resource('privateNotes', ['write']),
  resource('media', ['write']),
  resource('archives', ['read']),
  resource('creation', ['write']),
  resource('order', ['write']),
  resource('templates', ['write']),
  resource('serviceTypes', ['write']),
  resource('status', ['write']),
  resource('scheduling', ['read', 'write']),
  resource('positions', ['write']),
  resource('requests', ['write']),
  resource('teams', ['write']),
  resource('teamAssignments', ['write']),
  resource('teamRequests', ['write']),
  resource('live', ['read', 'write']),
  resource('reports', ['write']),
  resource('history', ['read']),
] as const satisfies readonly AppPermission<string>[];

// Editing service types requires access to the plans that use them.
export function plannerRights(grant: PermissionSet) {
  const read = (key: Resource) => grant[plannerResources[key]]?.includes('read') ?? false;
  const write = (key: Resource) => grant[plannerResources[key]]?.includes('write') ?? false;
  const canRead = read('plans');
  const canManageTypes = canRead && write('serviceTypes');
  return {
    canRead,
    canManageTypes,
    canCreate: canRead && write('creation'),
    canEditDetails: canRead && write('plans'),
    canChangeStatus: canRead && write('status'),
    canViewArchives: canRead && read('archives'),
    canViewDefaults:
      canRead &&
      (canManageTypes ||
        write('plans') ||
        write('creation') ||
        write('templates') ||
        read('archives') ||
        read('scheduling')),
  };
}

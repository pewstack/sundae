import type { AppPermission, PermissionAction, PermissionSet } from '@sundae/libs/registry';
import type {
  Restriction,
  PersonalChange,
  PlannerChange,
  ScheduleChange,
  VolunteerChange,
} from '../contracts';

export const plannerResources = {
  plans: 'planner.plans',
  privateNotes: 'planner.privateNotes',
  media: 'planner.media',
  drafts: 'planner.drafts',
  creation: 'planner.creation',
  order: 'planner.order',
  templates: 'planner.templates',
  serviceTypes: 'planner.serviceTypes',
  publication: 'planner.publication',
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

function liveRights(canRead: boolean, grants: PermissionSet) {
  const grant = grants[plannerResources.live];
  const canViewBackstage = canRead && Boolean(grant?.includes('read'));
  return { canViewBackstage, canDirect: canViewBackstage && Boolean(grant?.includes('write')) };
}

export const plannerPermissions = [
  resource('plans', ['read']),
  resource('privateNotes', ['write']),
  resource('media', ['write']),
  resource('drafts', ['read', 'write']),
  resource('creation', ['write']),
  resource('order', ['write']),
  resource('templates', ['write']),
  resource('serviceTypes', ['write']),
  resource('publication', ['write']),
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

function teamRights(canViewTeam: boolean, write: (key: Resource) => boolean) {
  return {
    canManageTeams: canViewTeam && write('teams'),
    canAssignLed: canViewTeam && write('teamAssignments'),
    canRequestLed: canViewTeam && write('teamRequests'),
    canAssign: canViewTeam && write('scheduling'),
    canManagePositions: canViewTeam && write('positions'),
    canSendRequests: canViewTeam && write('requests'),
  };
}

/**
 * Resolves the same prerequisites for navigation, server actions and locked roster reads.
 * @param grant Current church permissions.
 * @returns The Planner operations available in this church.
 */
function baseRights(grant: PermissionSet) {
  const read = (key: Resource) => grant[plannerResources[key]]?.includes('read') ?? false;
  const write = (key: Resource) => grant[plannerResources[key]]?.includes('write') ?? false;
  const canRead = read('plans');
  const canViewDrafts = canRead && read('drafts');
  const canCreate = canViewDrafts && write('creation');
  const canSaveTemplates = canViewDrafts && write('templates');
  const canViewTeam = canViewDrafts && read('scheduling');
  return {
    canRead,
    canViewDrafts,
    canUsePrivateNotes: canViewDrafts && write('privateNotes'),
    canManageMedia: canViewDrafts && write('media'),
    canEditDetails: canViewDrafts && write('drafts'),
    canCreate,
    canEditOrder: canViewDrafts && write('order'),
    canSaveTemplates,
    canViewTemplates: canCreate || canSaveTemplates,
    canManageTypes: canViewDrafts && write('serviceTypes'),
    canPublish: canViewDrafts && write('publication'),
    canChangeStatus: canViewDrafts && write('status'),
    canViewTeam,
    ...teamRights(canViewTeam, write),
    ...liveRights(canRead, grant),
    canReport: canRead && write('reports'),
    canViewHistory: canRead && read('history'),
  };
}

export type PlannerRights = ReturnType<typeof baseRights> & { restriction?: Restriction };

export function plannerRights(grant: PermissionSet): PlannerRights {
  return baseRights(grant);
}

export function restrictRights(rights: PlannerRights, restriction?: Restriction): PlannerRights {
  if (!restriction) {
    return rights;
  }
  if (restriction.assignedOnly) {
    return { ...plannerRights({}), canRead: rights.canRead, restriction };
  }
  return { ...rights, canManageMedia: false, canManageTeams: false, restriction };
}

export function permitsType(rights: PlannerRights, id: string) {
  return rights.restriction?.serviceTypeIds?.includes(id) ?? true;
}

export function delegatedLeader(rights: PlannerRights) {
  return (
    (rights.canAssignLed || rights.canRequestLed) &&
    !rights.canAssign &&
    !rights.canSendRequests &&
    !rights.canManagePositions &&
    !rights.canManageTeams
  );
}

export function staffingOnly(rights: PlannerRights) {
  return (
    delegatedLeader(rights) &&
    !rights.canEditOrder &&
    !rights.canPublish &&
    !rights.canEditDetails &&
    !rights.canCreate &&
    !rights.canSaveTemplates
  );
}

export function mayEditNote(rights: PlannerRights, note: { itemId?: string; audience: string }) {
  if (note.audience === 'private') {
    return rights.canUsePrivateNotes && !(note.itemId && staffingOnly(rights));
  }
  return note.itemId ? rights.canEditOrder : rights.canEditDetails;
}

export function canChangePlan(rights: PlannerRights, change: PlannerChange) {
  switch (change?.type) {
    case 'note': {
      return change.note && mayEditNote(rights, change.note);
    }
    case 'serviceType': {
      return rights.canManageTypes;
    }
    case 'plan': {
      return change.plan?.version === 0 ? rights.canCreate : rights.canEditDetails;
    }
    case 'copy':
    case 'useTemplate': {
      return rights.canCreate;
    }
    case 'order':
    case 'appendSong':
    case 'importCollection': {
      return rights.canEditOrder;
    }
    case 'saveTemplate': {
      return rights.canSaveTemplates;
    }
    case 'publish': {
      return rights.canPublish;
    }
    case 'cancel':
    case 'archive': {
      // Published status changes additionally require publishing access under the row lock.
      return rights.canChangeStatus;
    }
    default: {
      return false;
    }
  }
}

export function mayAssign(rights: PlannerRights) {
  return rights.canAssign || rights.canAssignLed;
}

export function canSendForPosition(rights: PlannerRights, led = false) {
  return rights.canSendRequests || (led && rights.canRequestLed);
}

export function canAssignPosition(rights: PlannerRights, led = false) {
  return rights.canAssign || (led && rights.canAssignLed);
}

export function personalScheduleChange(
  change: ScheduleChange,
): change is PersonalChange | VolunteerChange {
  return [
    'settings',
    'household',
    'availability',
    'respond',
    'withdraw',
    'signup',
    'askSubstitute',
    'answerSubstitute',
    'cancelSubstitute',
  ].includes(change?.type);
}

export function canChangeSchedule(rights: PlannerRights, change: ScheduleChange, led = false) {
  if (personalScheduleChange(change)) {
    return rights.canRead;
  }
  switch (change?.type) {
    case 'ministry':
    case 'position':
    case 'teamCalls':
    case 'duties':
    case 'regroup':
    case 'remove': {
      return rights.canManagePositions;
    }
    case 'sheet':
    case 'attendance':
    case 'assign': {
      return canAssignPosition(rights, led);
    }
    case 'request':
    case 'remind':
    case 'retry': {
      return canSendForPosition(rights, led);
    }
    default: {
      return false;
    }
  }
}

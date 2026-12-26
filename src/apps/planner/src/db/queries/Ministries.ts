import { churchTeams, churchTeamMembers } from '@sundae/app-churches/queries';
import { and, eq, inArray } from 'drizzle-orm';
import type {
  DutyScope,
  Ministry,
  MinistryDirectory,
  MinistryMember,
  Position,
} from '../../contracts';
import { permitsType } from '../../permissions';
import { sameServices } from '../../Volunteers';
import {
  plannerServiceTeamTable as service,
  plannerTeamPositionTable as teamRole,
  plannerQualificationTable as qualification,
} from '../index';
import type { ChurchScope, PositionRow } from './Volunteers';
import { assignee, roster } from './Volunteers';

type Accounts = Awaited<ReturnType<typeof roster>>;
type DirectoryTeam = MinistryDirectory['teams'][number];

async function loadMembers(
  scope: ChurchScope,
  options: {
    teams: Map<string, DirectoryTeam>;
    accounts: Accounts;
    ids: string[];
  },
) {
  const { teams, accounts, ids } = options;
  const members = await churchTeamMembers(scope, ids);
  const byTeam = new Map<string, Map<string, MinistryMember>>();
  for (const member of members) {
    const { userId, teamId, active, leader } = member;
    const person = accounts.get(userId);
    if (
      !person ||
      person.churchMemberId !== member.churchMemberId ||
      person.organizationMemberId !== member.organizationMemberId
    ) {
      continue;
    }
    const row: MinistryMember = { userId, active, leader, positionIds: [] };
    teams.get(teamId)?.members.push(row);
    const group = byTeam.get(teamId) ?? new Map<string, MinistryMember>();
    group.set(userId, row);
    byTeam.set(teamId, group);
  }
  const skills = await scope.db
    .select()
    .from(qualification)
    .where(and(eq(qualification.churchId, scope.churchId), inArray(qualification.teamId, ids)));
  for (const skill of skills) {
    byTeam.get(skill.teamId)?.get(skill.userId)?.positionIds.push(skill.positionId);
  }
}

// A shared team lock stabilizes membership, qualifications and service associations together.
export async function ministries(
  scope: ChurchScope & {
    accounts?: Accounts;
    ids?: string[];
    lock?: 'share' | 'update';
  },
) {
  const { db, churchId, accounts } = scope;
  const teams = new Map<string, DirectoryTeam>();
  if (scope.ids?.length === 0) {
    return teams;
  }
  const rows = await churchTeams(scope);
  if (!rows.length) {
    return teams;
  }
  for (const row of rows) {
    teams.set(row.id, { ...row, positions: [], serviceTypeIds: [], members: [] });
  }
  const ids = [...teams.keys()];
  const services = await db
    .select()
    .from(service)
    .where(and(eq(service.churchId, churchId), inArray(service.teamId, ids)));
  for (const link of services) {
    teams.get(link.teamId)?.serviceTypeIds.push(link.serviceTypeId);
  }
  const roles = await db
    .select()
    .from(teamRole)
    .where(and(eq(teamRole.churchId, churchId), inArray(teamRole.teamId, ids)))
    .orderBy(teamRole.name);
  for (const { teamId, id, name, needed } of roles) {
    teams.get(teamId)?.positions.push({ id, name, needed });
  }
  if (accounts) {
    await loadMembers(scope, { teams, accounts, ids });
  }
  return teams;
}

export function staffingAccess(options: {
  teams: Map<string, DirectoryTeam>;
  userId: string;
  serviceTypeId: string;
  target: Pick<Position, 'teamId' | 'teamPositionId'>;
}) {
  const { teams, userId, serviceTypeId, target } = options;
  const { teamId, teamPositionId } = target;
  const team = teamId ? teams.get(teamId) : undefined;
  const linked = Boolean(
    team?.serviceTypeIds.includes(serviceTypeId) &&
    team.positions.some((row) => row.id === teamPositionId),
  );
  const led =
    linked &&
    Boolean(team?.members.some((row) => row.userId === userId && row.active && row.leader));
  const qualified = new Set(
    team?.members
      .filter(
        (member) => member.active && teamPositionId && member.positionIds.includes(teamPositionId),
      )
      .map((member) => member.userId),
  );
  return {
    led,
    unlinked: Boolean(teamId && !linked),
    eligible(id: string) {
      if (!teamId && !teamPositionId) {
        return true;
      }
      return linked && qualified.has(id);
    },
  };
}

export function availableTeams(
  teams: Map<string, DirectoryTeam>,
  serviceTypeId: string,
): Ministry[] {
  return [...teams.values()]
    .filter((team) => team.serviceTypeIds.includes(serviceTypeId) && team.positions.length)
    .map(({ id, version, name, positions }) => ({ id, version, name, positions }))
    .toSorted((a, b) => a.name.localeCompare(b.name));
}

export function teamSlots(
  options: DutyScope & {
    team: Ministry;
    existing?: Position[];
    teamPositionId?: string;
  },
): Position[] {
  const { team, serviceId, existing, teamPositionId } = options;
  return team.positions.flatMap((role) => {
    if (teamPositionId && role.id !== teamPositionId) {
      return [];
    }
    const seats = new Set(
      existing
        ?.filter(
          (row) =>
            row.teamId === team.id && row.teamPositionId === role.id && sameServices(row, options),
        )
        .map((row) => row.seat),
    );
    const slots: Position[] = [];
    // Adding the whole team fills gaps up to its defaults. A single role adds one extra place.
    for (let seat = 1; seat <= (teamPositionId ? 100 : role.needed); seat += 1) {
      if (!seats.has(seat)) {
        slots.push({
          id: crypto.randomUUID(),
          teamId: team.id,
          teamPositionId: role.id,
          seat,
          name: role.name,
          group: team.name,
          serviceId,
          ...(options.serviceIds && { serviceIds: options.serviceIds }),
          ...(options.calls && { calls: options.calls }),
        });
        if (teamPositionId) {
          break;
        }
      }
    }
    return slots;
  });
}

async function draftTeams(
  scope: ChurchScope,
  source: {
    serviceTypeId: string;
    positions?: Position[];
    accounts?: Accounts;
  },
) {
  const { positions, serviceTypeId, accounts } = source;
  const ids = positions?.flatMap((slot) => (slot.teamId ? [slot.teamId] : []));
  const teams = await ministries({ ...scope, ids, accounts, lock: 'share' });
  if (
    positions?.some(
      (slot) => slot.teamId && !teams.get(slot.teamId)?.serviceTypeIds.includes(serviceTypeId),
    )
  ) {
    return 'team_unlinked' as const;
  }
  return teams;
}

export async function serviceTypeMoveError(
  scope: ChurchScope & { userId: string },
  options: { serviceTypeId: string; positions: PositionRow[]; assignments: PositionRow[] },
) {
  const { serviceTypeId, positions, assignments } = options;
  const ids = assignments.flatMap((row) => (row.userId ? [row.userId] : []));
  const accounts = ids.length ? await roster({ ...scope, lock: 'assignment' }, ids) : undefined;
  const teams = await draftTeams(scope, { serviceTypeId, positions, accounts });
  if (typeof teams === 'string') {
    return teams;
  }
  for (const row of assignments) {
    const person = accounts && assignee(row, accounts);
    const access = staffingAccess({ teams, userId: scope.userId, serviceTypeId, target: row });
    if (!person || !permitsType(person.rights, serviceTypeId) || !access.eligible(person.userId)) {
      return 'reschedule_blocked' as const;
    }
  }
  return null;
}

export async function draftPositions(
  scope: ChurchScope,
  source: {
    serviceTypeId: string;
    positions?: Position[];
  },
): Promise<Position[] | 'team_unlinked' | 'position_limit'> {
  const { positions, serviceTypeId } = source;
  const teams = await draftTeams(scope, source);
  if (typeof teams === 'string') {
    return teams;
  }
  if (positions) {
    return positions;
  }
  const slots = availableTeams(teams, serviceTypeId).flatMap((team) =>
    teamSlots({ team, serviceId: null }),
  );
  return slots.length > 100 ? 'position_limit' : slots;
}

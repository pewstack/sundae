import { churchTable } from '@sundae/app-churches/db';
import { saveChurchTeam, saveChurchTeamMember } from '@sundae/app-churches/queries';
import type { Database } from '@sundae/libs/db';
import { and, DrizzleQueryError, eq, inArray, ne, sum } from 'drizzle-orm';
import type { MinistryChange, MinistryDirectory, PlannerResult } from '../../contracts';
import { ministrySchema } from '../../validations';
import {
  plannerQualificationTable as skill,
  plannerServiceTeamTable as service,
  plannerServiceTypeTable as type,
  plannerTeamPositionTable as role,
} from '../index';
import { digest } from './Digest';
import { ministries } from './Ministries';
import type { ChurchScope } from './Volunteers';
import { roster } from './Volunteers';

type Options = { db: Database; churchId: string; userId: string };

export async function readMinistries(options: Options): Promise<MinistryDirectory | null> {
  const { churchId, userId } = options;
  return await options.db.transaction(
    async (db) => {
      const scope = { churchId, db };
      const accounts = await roster(scope);
      if (!accounts.get(userId)?.rights.canManageTeams) {
        return null;
      }
      const teams = await ministries({ ...scope, accounts });
      const types = await db
        .select({ id: type.id, name: type.name })
        .from(type)
        .where(eq(type.churchId, churchId))
        .orderBy(type.name);
      const people = await Promise.all(
        [...accounts.values()].map(async (person) => ({
          userId: person.userId,
          name: person.name,
          generation: await digest(person.membership),
        })),
      );
      return {
        types,
        people,
        teams: [...teams.values()].toSorted((a, b) => a.name.localeCompare(b.name)),
      };
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  );
}

// Configuration writes hold the church lock so two teams cannot both take the last place.
async function exceedsCapacity(
  scope: ChurchScope,
  options: {
    teamId: string;
    serviceTypeIds: string[];
    needed: number;
  },
) {
  const { teamId, serviceTypeIds, needed } = options;
  if (needed > 100) {
    return true;
  }
  if (!needed || !serviceTypeIds.length) {
    return false;
  }
  const totals = await scope.db
    .select({ count: sum(role.needed) })
    .from(service)
    .innerJoin(role, and(eq(role.churchId, service.churchId), eq(role.teamId, service.teamId)))
    .where(
      and(
        eq(service.churchId, scope.churchId),
        inArray(service.serviceTypeId, serviceTypeIds),
        ne(service.teamId, teamId),
      ),
    )
    .groupBy(service.serviceTypeId);
  return totals.some((row) => Number(row.count) + needed > 100);
}

async function saveServices(
  scope: ChurchScope,
  change: Extract<MinistryChange, { type: 'team' }> & { needed: number },
) {
  const { db, churchId } = scope;
  const { serviceTypeIds, id: teamId } = change;
  const types = await db
    .select({ id: type.id })
    .from(type)
    .where(and(eq(type.churchId, churchId), inArray(type.id, serviceTypeIds)));
  if (types.length !== serviceTypeIds.length) {
    return 'invalid';
  }
  if (await exceedsCapacity(scope, { teamId, serviceTypeIds, needed: change.needed })) {
    return 'position_limit';
  }
  await saveChurchTeam(scope, change);
  await db.delete(service).where(and(eq(service.churchId, churchId), eq(service.teamId, teamId)));
  if (serviceTypeIds.length) {
    await db
      .insert(service)
      .values(serviceTypeIds.map((serviceTypeId) => ({ churchId, teamId, serviceTypeId })));
  }
  return 'ok';
}

type Team = MinistryDirectory['teams'][number];

async function saveRole(
  scope: ChurchScope,
  options: { team: Team; change: Extract<MinistryChange, { type: 'role' }> },
): Promise<PlannerResult> {
  const { db, churchId } = scope;
  const { team, change } = options;
  const teamId = team.id;
  const { name, needed, positionId } = change;
  if (positionId && !team.positions.some((row) => row.id === positionId)) {
    return 'invalid';
  }
  const total = team.positions.reduce(
    (count, row) => count + (row.id === positionId ? 0 : row.needed),
    needed,
  );
  if (
    await exceedsCapacity(scope, { teamId, serviceTypeIds: team.serviceTypeIds, needed: total })
  ) {
    return 'position_limit';
  }
  await (positionId
    ? db
        .update(role)
        .set({ name, needed })
        .where(and(eq(role.churchId, churchId), eq(role.teamId, teamId), eq(role.id, positionId)))
    : db.insert(role).values({ churchId, teamId, id: crypto.randomUUID(), name, needed }));
  return 'ok';
}

async function saveMember(
  scope: ChurchScope,
  options: {
    team: Team;
    accounts: Awaited<ReturnType<typeof roster>>;
    change: Extract<MinistryChange, { type: 'member' }>;
  },
): Promise<PlannerResult> {
  const { db, churchId } = scope;
  const { team, change, accounts } = options;
  const teamId = team.id;
  const positions = new Set(team.positions.map((row) => row.id));
  const person = accounts.get(change.userId);
  if (!person || (await digest(person.membership)) !== change.generation) {
    return 'conflict';
  }
  if (change.positionIds.some((id) => !positions.has(id))) {
    return 'invalid';
  }
  const { organizationMemberId, churchMemberId } = person;
  await saveChurchTeamMember(scope, {
    teamId,
    organizationMemberId,
    churchMemberId,
    userId: person.userId,
    active: change.active,
    leader: change.leader,
  });
  await db
    .delete(skill)
    .where(
      and(eq(skill.churchId, churchId), eq(skill.teamId, teamId), eq(skill.userId, person.userId)),
    );
  if (change.positionIds.length) {
    await db.insert(skill).values(
      change.positionIds.map((positionId) => ({
        churchId,
        teamId,
        userId: person.userId,
        positionId,
      })),
    );
  }
  return 'ok';
}

async function apply(
  scope: ChurchScope & { userId: string },
  change: MinistryChange,
): Promise<PlannerResult> {
  const { db, churchId, userId } = scope;
  if (change.type !== 'member') {
    // Match app disablement's church-before-app lock order.
    await db
      .select({ id: churchTable.id })
      .from(churchTable)
      .where(eq(churchTable.id, churchId))
      .for('no key update');
  }
  const ids = change.type === 'member' ? [userId, change.userId] : [userId];
  const accounts = await roster({ ...scope, lock: 'assignment' }, ids);
  if (!accounts.get(userId)?.rights.canManageTeams) {
    return 'unavailable';
  }
  const teamId = change.id;
  const teams = await ministries({ ...scope, ids: [teamId], lock: 'update' });
  const team = teams.get(teamId);
  if ((team?.version ?? 0) !== change.version) {
    return 'conflict';
  }
  if (change.type === 'team') {
    const needed = team?.positions.reduce((total, row) => total + row.needed, 0) ?? 0;
    return await saveServices(scope, { ...change, needed });
  }
  if (!team) {
    return 'unavailable';
  }
  const result =
    change.type === 'role'
      ? await saveRole(scope, { team, change })
      : await saveMember(scope, { team, change, accounts });
  if (result === 'ok') {
    await saveChurchTeam(scope, team);
  }
  return result;
}

export async function changeMinistry(
  options: Options & { change: unknown },
): Promise<PlannerResult> {
  const parsed = ministrySchema.safeParse(options.change);
  if (!parsed.success) {
    return 'invalid';
  }
  const { churchId, userId } = options;
  try {
    return await options.db.transaction(
      async (db) => await apply({ db, churchId, userId }, parsed.data),
    );
  } catch (error) {
    const cause = error instanceof DrizzleQueryError ? error.cause : undefined;
    if (cause && 'code' in cause && cause.code === '23505') {
      return 'duplicate_ministry';
    }
    throw error;
  }
}

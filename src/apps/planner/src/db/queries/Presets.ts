import type { Database } from '@sundae/libs/db';
import { and, eq } from 'drizzle-orm';
import type { Lineup, LineupSummary, LineupTeam, PlannerResult, SavedView } from '../../contracts';
import { movePeriod, periodLength } from '../../MultiWeek';
import { canAssignPosition, permitsType } from '../../permissions';
import { presetSchema } from '../../validations';
import { plannerPresetTable as preset, plannerServiceTypeTable as service } from '../index';
import { ministries, staffingAccess } from './Ministries';
import type { Account, Audience } from './Notices';
import type { ChurchScope } from './Volunteers';
import { roster } from './Volunteers';

type Directory = Pick<Audience, 'teams' | 'accounts'>;
type Stored = typeof preset.$inferInsert.definition;

export function lineupTeam(
  options: Directory & {
    actor: Account;
    teamId: string;
    serviceTypeId: string;
  },
): LineupTeam | undefined {
  const { actor, accounts, teams, teamId, serviceTypeId } = options;
  const team = teams.get(teamId);
  if (!team || !team.positions.length || !permitsType(actor.rights, serviceTypeId)) {
    return undefined;
  }
  const roles: LineupTeam['roles'] = [];
  for (const role of team.positions) {
    const access = staffingAccess({
      teams,
      userId: actor.userId,
      serviceTypeId,
      target: { teamId, teamPositionId: role.id },
    });
    if (access.unlinked || !canAssignPosition(actor.rights, access.led)) {
      return undefined;
    }
    const eligible = team.members.flatMap(({ userId }) => {
      const person = accounts.get(userId);
      return person && permitsType(person.rights, serviceTypeId) && access.eligible(userId)
        ? [userId]
        : [];
    });
    roles.push({ ...role, eligible });
  }
  return { teamId, serviceTypeId, name: team.name, roles };
}

function owner(scope: ChurchScope, actor: Account) {
  return and(
    eq(preset.churchId, scope.churchId),
    eq(preset.userId, actor.userId),
    eq(preset.membership, actor.membership),
  );
}

export async function savedPresets(
  scope: ChurchScope,
  options: {
    userId?: string;
    teams?: LineupTeam[];
  },
) {
  const views: (SavedView & { id: string })[] = [];
  const lineups: LineupSummary[] = [];
  const { userId, teams } = options;
  if (userId) {
    const accounts = await roster(scope, [userId]);
    const actor = accounts.get(userId);
    if (actor) {
      const rows = await scope.db
        .select()
        .from(preset)
        .where(owner(scope, actor))
        .orderBy(preset.name);
      for (const { id, definition } of rows) {
        if (definition.type === 'view') {
          const type = definition.period.serviceTypeId;
          if (!type || permitsType(actor.rights, type)) {
            views.push({ id, ...definition });
          }
        } else {
          const { type, name, teamId, serviceTypeId } = definition;
          if (
            teams?.some((team) => team.teamId === teamId && team.serviceTypeId === serviceTypeId)
          ) {
            lineups.push({ id, type, name, teamId, serviceTypeId });
          }
        }
      }
    }
  }
  return { views, lineups };
}

export async function loadLineup(
  scope: ChurchScope,
  options: { actor: Account; id: string; write: boolean },
) {
  const query = scope.db
    .select()
    .from(preset)
    .where(and(owner(scope, options.actor), eq(preset.id, options.id)));
  const [row] = options.write ? await query.for('share') : await query;
  return row?.definition.type === 'lineup' ? row.definition : undefined;
}

function completeLineup(
  directory: Directory & { actor: Account },
  input: Lineup,
): Stored | undefined {
  const team = lineupTeam({ ...directory, ...input });
  if (!team || team.roles.reduce((sum, role) => sum + role.needed, 0) !== input.seats.length) {
    return undefined;
  }
  const seats = team.roles.flatMap((role) =>
    Array.from({ length: role.needed }, (_, index) => {
      const seat = index + 1;
      const entry = input.seats.find((row) => row.positionId === role.id && row.seat === seat);
      const person = entry && directory.accounts.get(entry.userId);
      return person && role.eligible.includes(person.userId)
        ? [{ positionId: role.id, seat, userId: person.userId, membership: person.membership }]
        : [];
    }).flat(),
  );
  return seats.length === input.seats.length ? { ...input, seats } : undefined;
}

export async function changePreset(options: {
  db: Database;
  churchId: string;
  userId: string;
  input: unknown;
}): Promise<PlannerResult> {
  const parsed = presetSchema.safeParse(options.input);
  if (!parsed.success) {
    return 'invalid';
  }
  const input = parsed.data;
  const { churchId, userId } = options;
  return await options.db.transaction(async (db) => {
    const scope = { churchId, db };
    const accounts = await roster(
      { ...scope, lock: 'assignment' },
      input.type === 'lineup' ? undefined : [userId],
    );
    const actor = accounts.get(userId);
    if (!actor) {
      return 'unavailable';
    }
    if (input.type === 'remove') {
      const removed = await db
        .delete(preset)
        .where(and(owner(scope, actor), eq(preset.id, input.id)))
        .returning({ id: preset.id });
      return removed.length ? 'ok' : 'conflict';
    }
    let definition: Stored | undefined;
    if (input.type === 'view') {
      const days = periodLength(input.period);
      if (
        days < 1 ||
        days > 366 ||
        (input.compare && movePeriod(input.period, -1).from < '0001-01-01')
      ) {
        return 'invalid_range';
      }
      const type = input.period.serviceTypeId;
      if (type) {
        const [match] = await db
          .select({ id: service.id })
          .from(service)
          .where(and(eq(service.churchId, churchId), eq(service.id, type)));
        if (!match || !permitsType(actor.rights, type)) {
          return 'unavailable';
        }
      }
      definition = input;
    } else {
      const teams = await ministries({ ...scope, accounts, ids: [input.teamId], lock: 'share' });
      definition = completeLineup({ accounts, teams, actor }, input);
      if (!definition) {
        return 'unavailable';
      }
    }
    const saved = await db
      .insert(preset)
      .values({
        id: crypto.randomUUID(),
        churchId,
        userId,
        membership: actor.membership,
        name: `${input.type}/${input.name.toLowerCase()}`,
        definition,
      })
      .onConflictDoNothing()
      .returning({ id: preset.id });
    return saved.length ? 'ok' : 'duplicate_preset';
  });
}

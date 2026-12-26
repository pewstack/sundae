import {
  churchTable,
  churchMemberTable,
  churchRoleTable,
  churchAppTable,
} from '@sundae/app-churches/db';
import { permissionsForChurchRole, resolveChurchRole } from '@sundae/app-churches/roles';
import { organizationMemberTable } from '@sundae/app-organizations/db';
import { parsePermissionSet } from '@sundae/app-organizations/validations';
import { songsApp } from '@sundae/app-songs/definition';
import { userTable } from '@sundae/app-users/db';
import type { DbExecutor } from '@sundae/libs/db';
import { allows } from '@sundae/libs/registry';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { plannerApp } from '../../AppDefinition';
import type {
  Restriction,
  LeaderChoice,
  OrderItem,
  Position,
  ServiceOrder,
  TeamPosition,
} from '../../contracts';
import { plannerRights, restrictRights } from '../../permissions';
import type { PlannerRights } from '../../permissions';
import type { LeaderOrder } from '../../Volunteers';
import { positionGroup, teamLink } from '../../Volunteers';
import {
  plannerPlanTable as plan,
  plannerPositionTable as position,
  plannerSettingsTable as settings,
} from '../index';
import type { Scope } from './Music';

export type ChurchScope = { db: DbExecutor; churchId: string };
type Account = {
  userId: string;
  membership: string;
  organizationMemberId: string;
  churchMemberId: string | null;
  name: string;
  verifiedEmail: string | null;
  admin: boolean;
  rights: PlannerRights;
  canReadSongs: boolean;
  canEditSongs: boolean;
};

// Serialize bookings across plans with availability changes. Dispatch takes share locks in the same order.
export async function lockVolunteers(db: DbExecutor, userIds: string[]) {
  await db
    .select({ id: userTable.id })
    .from(userTable)
    .where(inArray(userTable.id, userIds))
    .orderBy(userTable.id)
    .for('no key update');
}

async function lockRoster(scope: ChurchScope, ids?: string[]) {
  const { db, churchId } = scope;
  // Match setChurchMembership: lock organization memberships before church memberships.
  const members = await db
    .select({ userId: organizationMemberTable.userId })
    .from(organizationMemberTable)
    .innerJoin(churchTable, eq(churchTable.organizationId, organizationMemberTable.organizationId))
    .where(
      and(
        eq(churchTable.id, churchId),
        ids ? inArray(organizationMemberTable.userId, ids) : undefined,
      ),
    )
    .for('share', { of: organizationMemberTable });
  const userIds = members.map((member) => member.userId);

  // PostgreSQL cannot lock the nullable side of the outer joins below.
  await db
    .select({ id: churchMemberTable.id })
    .from(churchMemberTable)
    .where(
      and(eq(churchMemberTable.churchId, churchId), inArray(churchMemberTable.userId, userIds)),
    )
    .for('share');
  await db
    .select({ id: churchRoleTable.id })
    .from(churchRoleTable)
    .where(eq(churchRoleTable.churchId, churchId))
    .for('share');
  return userIds;
}

async function lockSongs(scope: ChurchScope) {
  const [enabled] = await scope.db
    .select({ id: churchAppTable.id })
    .from(churchAppTable)
    .where(
      and(
        eq(churchAppTable.churchId, scope.churchId),
        eq(churchAppTable.appId, songsApp.id),
        eq(churchAppTable.enabled, true),
      ),
    )
    .for('share');
  return Boolean(enabled);
}

export async function plannerAccounts(
  db: DbExecutor,
  options: {
    churchIds?: string[];
    userIds?: string[];
    lock?: 'assignment' | 'dispatch' | 'credit';
    songs?: boolean;
  },
) {
  const { churchIds, userIds, lock, songs = false } = options;
  const dispatch = lock === 'dispatch';
  const query = db
    .select({
      churchId: churchTable.id,
      userId: userTable.id,
      name: userTable.name,
      verifiedEmail: dispatch
        ? sql<string | null>`case when ${userTable.emailVerified} then ${userTable.email} end`
        : sql<null>`null`,
      orgMember: organizationMemberTable.id,
      organizationRole: organizationMemberTable.role,
      churchMember: churchMemberTable.id,
      churchRole: churchMemberTable.role,
      grant: churchRoleTable.permission,
      restriction: sql<Restriction | null>`(SELECT rule FROM jsonb_array_elements(${settings.restrictions}) rule
        WHERE rule->>'userId' = ${userTable.id})`,
    })
    .from(churchTable)
    .innerJoin(
      churchAppTable,
      and(
        eq(churchAppTable.churchId, churchTable.id),
        eq(churchAppTable.appId, plannerApp.id),
        eq(churchAppTable.enabled, true),
      ),
    )
    .innerJoin(
      organizationMemberTable,
      eq(organizationMemberTable.organizationId, churchTable.organizationId),
    )
    .leftJoin(settings, eq(settings.churchId, churchTable.id))
    .innerJoin(userTable, eq(userTable.id, organizationMemberTable.userId))
    .leftJoin(
      churchMemberTable,
      and(
        eq(churchMemberTable.churchId, churchTable.id),
        eq(churchMemberTable.userId, userTable.id),
      ),
    )
    .leftJoin(
      churchRoleTable,
      and(
        eq(churchRoleTable.churchId, churchTable.id),
        eq(churchRoleTable.name, churchMemberTable.role),
      ),
    )
    .where(
      and(
        churchIds ? inArray(churchTable.id, churchIds) : undefined,
        userIds ? inArray(userTable.id, userIds) : undefined,
      ),
    )
    .orderBy(...(dispatch ? [userTable.id] : [userTable.name, userTable.id]));
  const rows = lock
    ? await query.for('share', { of: dispatch ? [churchAppTable, userTable] : churchAppTable })
    : await query;
  const accounts: { churchId: string; account: Account }[] = [];
  for (const row of rows) {
    const role = resolveChurchRole(row);
    if (!role) {
      continue;
    }
    const permissions = permissionsForChurchRole({
      role,
      grant: parsePermissionSet(row.grant),
      apps: songs ? [plannerApp, songsApp] : [plannerApp],
    });
    const admin = role === 'admin';
    const restriction = admin ? undefined : (row.restriction ?? undefined);
    const rights = restrictRights(plannerRights(permissions), restriction);
    if (rights.canRead) {
      accounts.push({
        churchId: row.churchId,
        account: {
          userId: row.userId,
          name: row.name.includes('@') ? '' : row.name.trim().slice(0, 160),
          verifiedEmail: row.verifiedEmail,
          organizationMemberId: row.orgMember,
          churchMemberId: row.churchMember,
          membership: JSON.stringify([row.orgMember, row.churchMember]),
          admin,
          rights,
          canReadSongs: songs && allows(permissions, { 'songs.library': ['read'] }),
          canEditSongs: songs && allows(permissions, { 'songs.library': ['write'] }),
        },
      });
    }
  }
  return accounts;
}

// Match dashboard roles. A removed and re-added member gets no old requests.
export async function roster(
  scope: ChurchScope & { lock?: 'assignment' | 'dispatch' | 'credit' },
  ids?: string[],
) {
  const { churchId } = scope;
  const userIds = scope.lock ? await lockRoster(scope, ids) : ids;
  const songs = scope.lock === 'credit' && (await lockSongs(scope));
  const rows = await plannerAccounts(scope.db, {
    churchIds: [churchId],
    userIds,
    lock: scope.lock,
    songs,
  });
  return new Map(rows.map(({ account }) => [account.userId, account]));
}

// After locking the target, keep only the caller's grants that still hold through commit.
export async function lockPlanAccess(
  scope: Scope & { userId: string; publisher?: { id: string } },
) {
  const { db, churchId, userId, publisher, songs, coordinatorId } = scope;
  const lock = songs ? 'credit' : 'assignment';
  const accounts = await roster({ db, churchId, lock }, [userId]);
  const actor = accounts.get(userId);
  if (!actor) {
    return null;
  }
  return {
    db,
    churchId,
    rights: actor.rights,
    canPublish: publisher?.id === userId && actor.rights.canPublish,
    canReport: actor.rights.canReport,
    canChangeStatus: actor.rights.canChangeStatus,
    coordinatorId: coordinatorId === userId && actor.rights.canViewTeam ? userId : undefined,
    songs:
      songs?.userId === userId && actor.canReadSongs
        ? { userId, canEdit: songs.canEdit && actor.canEditSongs }
        : undefined,
  };
}

export type PositionRow = typeof position.$inferSelect;

export function vacant(row: PositionRow) {
  return row.status === null && row.userId === null && row.requestId === null;
}

export function locksSchedule(
  row: PositionRow,
): row is PositionRow & { status: 'pending' | 'accepted' } {
  return row.status === 'pending' || row.status === 'accepted';
}

export function assignee(
  row: Pick<PositionRow, 'userId' | 'membership'>,
  accounts: Map<string, Account>,
) {
  const user = row.userId ? accounts.get(row.userId) : undefined;
  return user && user.membership === row.membership ? user : undefined;
}

export function definition(row: Position): Position {
  return {
    ...teamLink(row),
    id: row.id,
    name: row.name,
    group: positionGroup(row.group),
    serviceId: row.serviceId,
    ...(row.serviceIds && { serviceIds: row.serviceIds }),
    ...(row.calls && { calls: row.calls }),
  };
}

export function staffingRole(
  row: Position & Pick<PositionRow, 'status'>,
  member: Account | undefined,
) {
  const status: TeamPosition['status'] = row.status && !member ? 'revoked' : (row.status ?? 'open');
  return { ...definition(row), status };
}

export async function positionsFor(scope: ChurchScope, planId: string | string[]) {
  return await scope.db
    .select()
    .from(position)
    .where(
      and(
        eq(position.churchId, scope.churchId),
        Array.isArray(planId) ? inArray(position.planId, planId) : eq(position.planId, planId),
      ),
    )
    .orderBy(position.createdAt, position.id);
}

function resolvedName(account: Account | undefined, fallback: string) {
  if (account?.name) {
    return account.name;
  }
  return fallback;
}

export async function leaderOrders(scope: ChurchScope, ids: string[]) {
  const orders = await scope.db
    .select({
      id: plan.id,
      items: sql<LeaderOrder['items']>`(
        SELECT coalesce(jsonb_agg(jsonb_build_object(
          'positionId', item->'positionId', 'serviceIds', item->'serviceIds'
        )), '[]'::jsonb)
        FROM jsonb_array_elements(${plan.order}->'items') item WHERE item ? 'positionId'
      )`,
    })
    .from(plan)
    .where(and(eq(plan.churchId, scope.churchId), inArray(plan.id, ids)));
  return new Map(orders.map((order) => [order.id, order]));
}

type LeaderItem = Pick<OrderItem, 'id' | 'positionId' | 'memberId' | 'leader'>;

export async function leaderAccounts(
  scope: ChurchScope & { coordinatorId?: string },
  data: { positions: PositionRow[]; orders: { items: LeaderItem[] }[] },
) {
  const items = data.orders.flatMap((order) => order.items);
  const linked = new Set(items.map((item) => item.positionId));
  const ids = new Set(items.flatMap((item) => (item.memberId ? [item.memberId] : [])));
  for (const row of data.positions) {
    if (row.userId && row.status === 'accepted' && (scope.coordinatorId || linked.has(row.id))) {
      ids.add(row.userId);
    }
  }
  return ids.size ? await roster(scope, [...ids]) : new Map<string, Account>();
}

export function resolveOrder<Item extends LeaderItem>(options: {
  order: { items: Item[]; targetMinutes: number | null };
  positions: PositionRow[];
  accounts: Map<string, Account>;
}) {
  const { order, positions, accounts } = options;
  const byId = new Map(positions.map((row) => [row.id, row]));
  const leaders: Record<string, string> = {};
  const items = order.items.map((item) => {
    if (item.memberId) {
      const account = accounts.get(item.memberId);
      if (account?.name) {
        leaders[item.id] = account.userId;
      }
      return { ...item, leader: account?.name ?? '' };
    }
    if (!item.positionId) {
      return item;
    }
    const row = byId.get(item.positionId);
    const account = row?.status === 'accepted' ? assignee(row, accounts) : undefined;
    if (account) {
      leaders[item.id] = account.userId;
    }
    return { ...item, leader: resolvedName(account, row?.name ?? '') };
  });
  return { leaders, order: { ...order, items } };
}

export async function resolveLeaders(
  scope: ChurchScope & { coordinatorId?: string },
  source: { id: string; order: ServiceOrder },
) {
  const positions = await positionsFor(scope, source.id);
  const accounts = await leaderAccounts(scope, { positions, orders: [source.order] });
  const choices: LeaderChoice[] = positions.map((row) => ({
    ...definition({ ...row, calls: undefined }),
    leader:
      scope.coordinatorId && row.status === 'accepted'
        ? resolvedName(assignee(row, accounts), row.name)
        : row.name,
  }));
  return { choices, ...resolveOrder({ order: source.order, positions, accounts }) };
}

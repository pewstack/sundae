import {
  churchTable,
  churchMemberTable,
  churchRoleTable,
  churchAppTable,
} from '@sundae/app-churches/db';
import { permissionsForChurchRole, resolveChurchRole } from '@sundae/app-churches/roles';
import { organizationMemberTable } from '@sundae/app-organizations/db';
import { parsePermissionSet } from '@sundae/app-organizations/validations';
import { userTable } from '@sundae/app-users/db';
import type { DbExecutor } from '@sundae/libs/db';
import { allows } from '@sundae/libs/registry';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { plannerApp } from '../../AppDefinition';
import type { LeaderChoice, Position, ServiceOrder } from '../../contracts';
import { plannerPositionTable as position } from '../index';

export type ChurchScope = { db: DbExecutor; churchId: string };
type Account = {
  userId: string;
  membership: string;
  name: string;
  verifiedEmail: string | null;
  coordinator: boolean;
};

async function lockDispatchRoster(scope: ChurchScope, ids?: string[]) {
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

// Match dashboard roles. A removed and re-added member gets no old requests.
export async function roster(scope: ChurchScope & { dispatch?: boolean }, ids?: string[]) {
  const { db, churchId } = scope;
  const userIds = scope.dispatch ? await lockDispatchRoster(scope, ids) : ids;
  const query = db
    .select({
      userId: userTable.id,
      name: userTable.name,
      verifiedEmail: scope.dispatch
        ? sql<string | null>`case when ${userTable.emailVerified} then ${userTable.email} end`
        : sql<null>`null`,
      orgMember: organizationMemberTable.id,
      organizationRole: organizationMemberTable.role,
      churchMember: churchMemberTable.id,
      churchRole: churchMemberTable.role,
      grant: churchRoleTable.permission,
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
    .where(and(eq(churchTable.id, churchId), userIds ? inArray(userTable.id, userIds) : undefined))
    .orderBy(userTable.name, userTable.id);
  const rows = scope.dispatch
    ? await query.for('share', { of: [churchAppTable, userTable] })
    : await query;
  const accounts = new Map<string, Account>();
  for (const row of rows) {
    const role = resolveChurchRole(row);
    if (!role) {
      continue;
    }
    const permissions = permissionsForChurchRole({
      role,
      grant: parsePermissionSet(row.grant),
      apps: [plannerApp],
    });
    if (allows(permissions, { 'planner.plans': ['read'] })) {
      accounts.set(row.userId, {
        userId: row.userId,
        name: row.name.includes('@') ? '' : row.name.trim().slice(0, 160),
        verifiedEmail: row.verifiedEmail,
        membership: JSON.stringify([row.orgMember, row.churchMember]),
        coordinator: allows(permissions, {
          'planner.plans': ['write'],
          'planner.scheduling': ['write'],
        }),
      });
    }
  }
  return accounts;
}

export type PositionRow = typeof position.$inferSelect;

export function locksSchedule(
  row: PositionRow,
): row is PositionRow & { status: 'pending' | 'accepted' } {
  return row.status === 'pending' || row.status === 'accepted';
}

export function assignee(row: PositionRow, accounts: Map<string, Account>) {
  const user = row.userId ? accounts.get(row.userId) : undefined;
  return user && user.membership === row.membership ? user : undefined;
}

export function definition(row: Position): Position {
  return { id: row.id, name: row.name, serviceId: row.serviceId };
}

export async function positionsFor(scope: ChurchScope, planId: string) {
  return await scope.db
    .select()
    .from(position)
    .where(and(eq(position.churchId, scope.churchId), eq(position.planId, planId)))
    .orderBy(position.createdAt, position.id);
}

function resolvedName(account: Account | undefined, fallback: string) {
  if (account?.name) {
    return account.name;
  }
  return fallback;
}

export async function resolveLeaders(
  scope: ChurchScope & { coordinatorId?: string },
  source: { id: string; order: ServiceOrder },
) {
  const positions = await positionsFor(scope, source.id);
  const linked = new Set(source.order.items.map((item) => item.positionId));
  const ids = positions.flatMap((row) =>
    row.userId && row.status === 'accepted' && (scope.coordinatorId || linked.has(row.id))
      ? [row.userId]
      : [],
  );
  ids.push(...source.order.items.flatMap((item) => (item.memberId ? [item.memberId] : [])));
  const accounts = ids.length ? await roster(scope, ids) : new Map<string, Account>();
  const choices: LeaderChoice[] = positions.map((row) => ({
    ...definition(row),
    leader:
      scope.coordinatorId && row.status === 'accepted'
        ? resolvedName(assignee(row, accounts), row.name)
        : row.name,
  }));
  const leaders: Record<string, string> = {};
  const items = source.order.items.map((item) => {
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
    const row = positions.find((entry) => entry.id === item.positionId);
    const account = row?.status === 'accepted' ? assignee(row, accounts) : undefined;
    if (account) {
      leaders[item.id] = account.userId;
    }
    return { ...item, leader: resolvedName(account, row?.name ?? '') };
  });
  return { choices, leaders, order: { ...source.order, items } };
}

import { churchTable, churchMemberTable, churchTeamMemberTable } from '@sundae/app-churches/db';
import { organizationMemberTable } from '@sundae/app-organizations/db';
import type { Database } from '@sundae/libs/db';
import type { SQL } from 'drizzle-orm';
import { and, eq, inArray, sql } from 'drizzle-orm';
import type { PgColumn } from 'drizzle-orm/pg-core';
import type { Restriction, PlannerResult, PlannerSettings } from '../../contracts';
import type { PlannerRights } from '../../permissions';
import { restrictRights } from '../../permissions';
import { settingsSchema } from '../../validations';
import {
  plannerPlanTable as plan,
  plannerQualificationTable as qualification,
  plannerServiceTeamTable as serviceTeam,
  plannerServiceTypeTable as serviceType,
  plannerSettingsTable as settings,
  plannerPositionTable as position,
} from '../index';
import type { ChurchScope } from './Volunteers';
import { roster } from './Volunteers';

export async function configuration(scope: ChurchScope) {
  const [row] = await scope.db.select().from(settings).where(eq(settings.churchId, scope.churchId));
  return row ?? { version: 0, categories: [], restrictions: [] };
}

export async function readRestriction(
  scope: ChurchScope & { userId: string },
  saved?: Restriction[],
): Promise<Restriction | undefined> {
  const { restrictions } = saved ? { restrictions: saved } : await configuration(scope);
  const rule = restrictions.find((entry) => entry.userId === scope.userId);
  if (!rule) {
    return undefined;
  }
  const accounts = await roster(scope, [scope.userId]);
  return accounts.get(scope.userId)?.admin ? undefined : rule;
}

// The dashboard supplies verified grants. Other entry points (including Songs)
// can supply the account separately. Never widen a grant captured by an earlier read.
export async function currentRights(
  scope: ChurchScope & {
    userId?: string;
    coordinatorId?: string;
    rights: PlannerRights;
  },
  saved?: Restriction[],
) {
  const userId = scope.userId ?? scope.coordinatorId;
  return userId
    ? restrictRights(scope.rights, await readRestriction({ ...scope, userId }, saved))
    : scope.rights;
}

export function typeFilter(column: PgColumn, rights: PlannerRights) {
  const ids = rights.restriction?.serviceTypeIds;
  return ids ? inArray(column, ids) : undefined;
}

// Only a current invitation or confirmation for a service in this plan grants access.
function assigned(userId: string) {
  return sql`EXISTS (
    SELECT FROM ${position} p
    JOIN ${churchTable} c ON c.id = p.church_id
    JOIN ${organizationMemberTable} o ON o.organization_id = c.organization_id AND o.user_id = p.user_id
    LEFT JOIN ${churchMemberTable} m ON m.church_id = c.id AND m.user_id = p.user_id
    WHERE p.church_id = ${plan.churchId} AND p.plan_id = ${plan.id}
      AND p.user_id = ${userId} AND p.membership = concat('[',to_json(o.id)::text,',',coalesce(to_json(m.id)::text,'null'),']')
      AND p.status IN ('pending', 'accepted') AND p.request_id IS NOT NULL
      AND NOT ${plan.archived} AND NOT ${plan.cancelled}
      AND EXISTS (SELECT FROM jsonb_array_elements(${plan.times}) t
        WHERE t->>'kind' = 'service'
        AND (CASE WHEN p.service_ids IS NOT NULL THEN p.service_ids ? (t->>'id')
          ELSE p.service_id IS NULL OR p.service_id = t->>'id' END))
      AND (p.team_id IS NULL OR EXISTS (
        SELECT FROM ${churchTeamMemberTable} tm
        JOIN ${qualification} q USING (church_id, team_id, user_id)
        JOIN ${serviceTeam} st USING (church_id, team_id)
        WHERE tm.church_id = c.id AND tm.user_id = p.user_id AND tm.team_id = p.team_id
        AND tm.active AND tm.organization_member_id = o.id AND tm.church_member_id IS NOT DISTINCT FROM m.id
        AND q.position_id = p.team_position_id AND st.service_type_id = ${plan.serviceTypeId}))
  )`;
}

export function planFilter(rights: PlannerRights): SQL | undefined {
  const rule = rights.restriction;
  return and(
    typeFilter(plan.serviceTypeId, rights),
    rule?.assignedOnly ? assigned(rule.userId) : undefined,
  );
}

// Recheck the service types after locking the selected plans.
export async function permitsPlans(
  scope: ChurchScope,
  options: { rights: PlannerRights; ids: string[] },
) {
  const { rights, ids } = options;
  if (!rights.restriction) {
    return true;
  }
  const visible = await scope.db
    .select({ id: plan.id })
    .from(plan)
    .where(and(eq(plan.churchId, scope.churchId), inArray(plan.id, ids), planFilter(rights)));
  return visible.length === ids.length;
}

export async function readSettings(
  scope: ChurchScope & { userId?: string },
): Promise<PlannerSettings | undefined> {
  if (!scope.userId) {
    return undefined;
  }
  const accounts = await roster(scope);
  if (!accounts.get(scope.userId)?.admin) {
    return undefined;
  }
  const { version, categories } = await configuration(scope);
  return {
    version,
    categories,
    people: [...accounts.values()]
      .filter((row) => !row.admin)
      .map(({ userId, name, rights }) => ({ userId, name, restriction: rights.restriction })),
  };
}

export async function changeSettings(options: {
  db: Database;
  churchId: string;
  userId: string;
  change: unknown;
}): Promise<PlannerResult> {
  const parsed = settingsSchema.safeParse(options.change);
  if (!parsed.success) {
    return 'invalid';
  }
  const { churchId, userId } = options;
  const change = parsed.data;
  return await options.db.transaction(async (db) => {
    const scope = { db, churchId };
    const accounts = await roster(
      { ...scope, lock: 'assignment' },
      change.type === 'access' ? [userId, change.restriction.userId] : [userId],
    );
    if (!accounts.get(userId)?.admin) {
      return 'unavailable';
    }
    await db.insert(settings).values({ churchId, version: 0 }).onConflictDoNothing();
    const [current] = await db
      .select()
      .from(settings)
      .where(eq(settings.churchId, churchId))
      .for('update');
    if (!current || current.version !== change.version) {
      return 'conflict';
    }
    const { categories, restrictions } = current;
    if (change.type === 'category') {
      const row = change.category;
      const index = categories.findIndex((entry) => entry.id === row.id);
      if (
        (index === -1 && (categories.length >= 100 || row.archived)) ||
        categories.some(
          (entry) => entry.id !== row.id && entry.name.toLowerCase() === row.name.toLowerCase(),
        )
      ) {
        return 'invalid';
      }
      categories[index === -1 ? categories.length : index] = row;
    } else {
      const rule = change.restriction;
      const target = accounts.get(rule.userId);
      if (!target || target.admin) {
        return 'unavailable';
      }
      if (rule.serviceTypeIds) {
        const types = await db
          .select({ id: serviceType.id })
          .from(serviceType)
          .where(
            and(eq(serviceType.churchId, churchId), inArray(serviceType.id, rule.serviceTypeIds)),
          );
        if (types.length !== rule.serviceTypeIds.length) {
          return 'invalid';
        }
      }
      const index = restrictions.findIndex((entry) => entry.userId === rule.userId);
      if (index !== -1) {
        restrictions.splice(index, 1);
      }
      if (rule.assignedOnly || rule.serviceTypeIds) {
        restrictions.push(rule);
      }
    }
    await db
      .update(settings)
      .set({ categories, restrictions, version: current.version + 1 })
      .where(eq(settings.churchId, churchId));
    return 'ok';
  });
}

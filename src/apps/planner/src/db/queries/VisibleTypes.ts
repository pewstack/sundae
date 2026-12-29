import { churchTable, churchMemberTable, churchTeamMemberTable } from '@sundae/app-churches/db';
import { organizationMemberTable } from '@sundae/app-organizations/db';
import type { Database } from '@sundae/libs/db';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import {
  plannerPlanTable as plan,
  plannerQualificationTable as qualification,
  plannerServiceTeamTable as serviceTeam,
  plannerServiceTypeTable as types,
  plannerPositionTable as position,
} from '../index';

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

export function planFilter(
  access: { allowedIds?: string[] | null; assignedOnly: boolean },
  userId: string,
) {
  return and(
    access.allowedIds ? inArray(plan.serviceTypeId, access.allowedIds) : undefined,
    access.assignedOnly ? assigned(userId) : undefined,
  );
}

// Readers see times and venues from accessible services, never unpublished defaults.
export async function visibleTypes(
  scope: { db: Database; churchId: string; userId: string },
  access: {
    canViewDefaults: boolean;
    allowedIds?: string[] | null;
    assignedOnly: boolean;
  },
) {
  const filter = access.allowedIds ? inArray(types.id, access.allowedIds) : undefined;
  const fields = { id: types.id, version: types.version, name: types.name };
  if (access.canViewDefaults && !access.assignedOnly) {
    return await scope.db
      .select({ ...fields, venue: types.venue, timezone: types.timezone, time: types.time })
      .from(types)
      .where(and(eq(types.churchId, scope.churchId), filter))
      .orderBy(types.name);
  }
  const firstService = sql<string>`jsonb_path_query_first(${plan.times},
    '$[*] ? (@.kind == "service" && (!exists(@.dayOffset) || @.dayOffset == 0)).time') #>> '{}'`;
  return await scope.db
    .selectDistinctOn([plan.serviceTypeId], {
      ...fields,
      venue: plan.venue,
      timezone: plan.timezone,
      time: firstService,
    })
    .from(plan)
    .innerJoin(types, and(eq(types.churchId, plan.churchId), eq(types.id, plan.serviceTypeId)))
    .where(
      and(
        eq(plan.churchId, scope.churchId),
        eq(plan.archived, false),
        planFilter(access, scope.userId),
      ),
    )
    .orderBy(plan.serviceTypeId, desc(plan.date), plan.id);
}

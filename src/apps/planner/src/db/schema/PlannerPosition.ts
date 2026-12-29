import { userTable } from '@sundae/app-users/db';
import { sql } from 'drizzle-orm';
import {
  check,
  integer,
  foreignKey,
  index,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import type { CallRules, ResponseStatus } from '../../contracts';
import { plannerPlanTable } from './PlannerPlan';
import { plannerTeamPositionTable } from './PlannerTeamPosition';

export const plannerPositionTable = pgTable(
  'planner_position',
  {
    churchId: text('church_id').notNull(),
    planId: text('plan_id').notNull(),
    id: text('id').notNull(),
    name: text('name').notNull(),
    serviceId: text('service_id'),
    serviceIds: jsonb('service_ids').$type<string[]>(),
    calls: jsonb('calls').$type<CallRules>(),
    attendance: jsonb('attendance').$type<CallRules>(),
    userId: text('user_id').references(() => userTable.id, {
      onDelete: 'set null',
    }),
    membership: text('membership'),
    requestId: text('request_id'),
    status: text('status').$type<ResponseStatus>(),
    respondedAt: timestamp('responded_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    group: text('group_label'),
    teamId: text('team_id'),
    teamPositionId: text('team_position_id'),
    seat: integer('seat'),
    signupId: text('signup_id'),
    declineReason: text('decline_reason'),
    declinedUsers: jsonb('declined_users').$type<string[]>(),
    automatic: jsonb('automatic').$type<{
      runId: string;
      actor: string;
      count: number;
      version: number;
      previous: {
        services?: { serviceId: string | null; serviceIds: string[] | null };
        signupId: string | null;
        userId: string | null;
        membership: string | null;
        requestId: string | null;
        status: ResponseStatus | null;
        respondedAt: string | null;
        declineReason: string | null;
        attendance: CallRules | null;
      };
    }>(),
    substitute: jsonb('substitute').$type<{ id: string; userId: string; membership: string }>(),
  },
  (table) => [
    primaryKey({ columns: [table.churchId, table.id] }),
    foreignKey({
      name: 'planner_position_plan_fk',
      columns: [table.churchId, table.planId],
      foreignColumns: [plannerPlanTable.churchId, plannerPlanTable.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'planner_position_team_fk',
      columns: [table.churchId, table.teamId, table.teamPositionId],
      foreignColumns: [
        plannerTeamPositionTable.churchId,
        plannerTeamPositionTable.teamId,
        plannerTeamPositionTable.id,
      ],
    }),
    check(
      'planner_position_team_link',
      sql`num_nonnulls(${table.teamId}, ${table.teamPositionId}, ${table.seat}) = 0 or
      (num_nonnulls(${table.teamId}, ${table.teamPositionId}, ${table.seat}) = 3 and ${table.seat} between 1 and 100)`,
    ),
    index('planner_position_team_idx').on(table.churchId, table.teamId, table.teamPositionId),
    index('planner_position_plan_idx').on(table.churchId, table.planId),
    index('planner_position_user_idx').on(table.churchId, table.userId),
  ],
);

import { userTable } from '@sundae/app-users/db';
import { foreignKey, index, pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core';
import type { ResponseStatus } from '../../contracts';
import { plannerPlanTable } from './PlannerPlan';

export const plannerPositionTable = pgTable(
  'planner_position',
  {
    churchId: text('church_id').notNull(),
    planId: text('plan_id').notNull(),
    id: text('id').notNull(),
    name: text('name').notNull(),
    serviceId: text('service_id'),
    userId: text('user_id').references(() => userTable.id, {
      onDelete: 'set null',
    }),
    membership: text('membership'),
    requestId: text('request_id'),
    status: text('status').$type<ResponseStatus>(),
    respondedAt: timestamp('responded_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    group: text('group_label'),
  },
  (table) => [
    primaryKey({ columns: [table.churchId, table.id] }),
    foreignKey({
      name: 'planner_position_plan_fk',
      columns: [table.churchId, table.planId],
      foreignColumns: [plannerPlanTable.churchId, plannerPlanTable.id],
    }).onDelete('cascade'),
    index('planner_position_plan_idx').on(table.churchId, table.planId),
    index('planner_position_user_idx').on(table.churchId, table.userId),
  ],
);

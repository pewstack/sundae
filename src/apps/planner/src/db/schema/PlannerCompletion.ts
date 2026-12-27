import { foreignKey, jsonb, pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core';
import type { Performance } from '../../contracts';
import { plannerPlanTable } from './PlannerPlan';

// One independent, replaceable report per service time.
export const plannerCompletionTable = pgTable(
  'planner_completion',
  {
    churchId: text('church_id').notNull(),
    planId: text('plan_id').notNull(),
    serviceId: text('service_id').notNull(),
    token: text('token').notNull(),
    songs: jsonb('songs').$type<Performance[]>().notNull(),
    authorId: text('author_id').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.churchId, table.planId, table.serviceId] }),
    foreignKey({
      name: 'planner_completion_plan_fk',
      columns: [table.churchId, table.planId],
      foreignColumns: [plannerPlanTable.churchId, plannerPlanTable.id],
    }).onDelete('cascade'),
  ],
);

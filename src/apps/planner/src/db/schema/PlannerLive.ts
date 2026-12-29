import { bigint, foreignKey, jsonb, pgTable, primaryKey, text } from 'drizzle-orm/pg-core';
import type { Run } from '../../Live';
import { plannerPlanTable } from './PlannerPlan';

export const plannerLiveTable = pgTable(
  'planner_live',
  {
    churchId: text('church_id').notNull(),
    planId: text('plan_id').notNull(),
    serviceId: text('service_id').notNull(),
    start: bigint('start', { mode: 'number' }).notNull(),
    revision: text('revision').notNull(),
    run: jsonb('run').$type<Run>().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.churchId, table.planId, table.serviceId, table.start] }),
    foreignKey({
      name: 'planner_live_plan_fk',
      columns: [table.churchId, table.planId],
      foreignColumns: [plannerPlanTable.churchId, plannerPlanTable.id],
    }).onDelete('cascade'),
  ],
);

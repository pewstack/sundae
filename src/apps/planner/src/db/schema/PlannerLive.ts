import { bigint, foreignKey, jsonb, pgTable, primaryKey, text } from 'drizzle-orm/pg-core';
import type { Run } from '../../Live';
import { plannerPublicationTable } from './PlannerPublication';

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
      name: 'planner_live_publication_fk',
      columns: [table.churchId, table.planId],
      foreignColumns: [plannerPublicationTable.churchId, plannerPublicationTable.id],
    }).onDelete('cascade'),
  ],
);

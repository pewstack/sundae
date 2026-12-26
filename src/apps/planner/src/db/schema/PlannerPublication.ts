import {
  foreignKey,
  index,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import type { PlanDifference } from '../../contracts';
import { planColumns, plannerPlanTable } from './PlannerPlan';

export const plannerPublicationTable = pgTable(
  'planner_publication',
  {
    ...planColumns(),
    leaders: jsonb('leaders').$type<Record<string, string>>().default({}).notNull(),
    serviceName: text('service_name').notNull(),
    authorId: text('author_id').notNull(),
    author: text('author').notNull(),
    publishedAt: timestamp('published_at', { withTimezone: true }).notNull(),
    changes: jsonb('changes').$type<PlanDifference[]>().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.churchId, table.id] }),
    foreignKey({
      name: 'planner_publication_plan_fk',
      columns: [table.churchId, table.id],
      foreignColumns: [plannerPlanTable.churchId, plannerPlanTable.id],
    }).onDelete('cascade'),
    index('planner_publication_date_idx').on(table.churchId, table.archived, table.date, table.id),
  ],
);

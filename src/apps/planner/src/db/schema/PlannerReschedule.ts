import {
  foreignKey,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import type { RescheduleReview, ResponseStatus } from '../../contracts';
import { plannerPlanTable } from './PlannerPlan';

// Keep the original reply and its duty even if the live position is later refilled or removed.
export const plannerRescheduleTable = pgTable(
  'planner_reschedule',
  {
    churchId: text('church_id').notNull(),
    planId: text('plan_id').notNull(),
    version: integer('version').notNull(),
    actorId: text('actor_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    before: jsonb('before').$type<RescheduleReview['before']>().notNull(),
    after: jsonb('after').$type<RescheduleReview['after']>().notNull(),
    assignments: jsonb('assignments')
      .$type<
        {
          id: string;
          name: string;
          userId: string | null;
          status: ResponseStatus | null;
          respondedAt: string | null;
          requestId: string | null;
          nextRequestId: string | null;
          nextStatus: ResponseStatus | null;
          before: string[];
          after: string[];
        }[]
      >()
      .notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.churchId, table.planId, table.version] }),
    foreignKey({
      name: 'planner_reschedule_plan_fk',
      columns: [table.churchId, table.planId],
      foreignColumns: [plannerPlanTable.churchId, plannerPlanTable.id],
    }).onDelete('cascade'),
  ],
);

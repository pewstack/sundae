import { boolean, foreignKey, index, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import type { DeliveryState } from '../../contracts';
import { plannerPositionTable } from './PlannerPosition';

export const plannerDeliveryTable = pgTable(
  'planner_delivery',
  {
    id: text('id').primaryKey(),
    churchId: text('church_id').notNull(),
    positionId: text('position_id').notNull(),
    requestId: text('request_id').notNull(),
    reminder: boolean('reminder').notNull(),
    locale: text('locale').notNull(),
    outcome: text('outcome').$type<DeliveryState>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    retriedAt: timestamp('retried_at', { withTimezone: true }),
    retryAt: timestamp('retry_at', { withTimezone: true }),
    payloadDigest: text('payload_digest'),
  },
  (table) => [
    foreignKey({
      name: 'planner_delivery_position_fk',
      columns: [table.churchId, table.positionId],
      foreignColumns: [plannerPositionTable.churchId, plannerPositionTable.id],
    }).onDelete('cascade'),
    index('planner_delivery_request_idx').on(table.churchId, table.requestId, table.createdAt),
    index('planner_delivery_position_idx').on(table.churchId, table.positionId),
  ],
);

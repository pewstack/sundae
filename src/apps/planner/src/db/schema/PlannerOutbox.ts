import { index, integer, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { plannerNoticeTable } from './PlannerNotice';

export const plannerOutboxTable = pgTable(
  'planner_outbox',
  {
    id: text('id').primaryKey(),
    noticeId: text('notice_id')
      .notNull()
      .references(() => plannerNoticeTable.id, { onDelete: 'cascade' }),
    channel: text('channel').notNull(),
    attempts: integer('attempts').default(0).notNull(),
    availableAt: timestamp('available_at', { withTimezone: true }).defaultNow(),
    outcome: text('outcome').default('queued').notNull(),
    payloadDigest: text('payload_digest'),
  },
  (table) => [
    uniqueIndex('planner_outbox_channel_idx').on(table.noticeId, table.channel),
    index('planner_outbox_due_idx').on(table.availableAt),
  ],
);

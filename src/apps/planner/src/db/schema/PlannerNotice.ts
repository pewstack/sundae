import { churchTable } from '@sundae/app-churches/db';
import { userTable } from '@sundae/app-users/db';
import { index, jsonb, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';

export const plannerNoticeTable = pgTable(
  'planner_notice',
  {
    id: text('id').primaryKey(),
    churchId: text('church_id')
      .notNull()
      .references(() => churchTable.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => userTable.id, { onDelete: 'cascade' }),
    membership: text('membership').notNull(),
    event: text('event').notNull(),
    scope: jsonb('scope').notNull(),
    content: jsonb('content').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('planner_notice_event_idx').on(table.churchId, table.userId, table.event),
    index('planner_notice_inbox_idx').on(table.churchId, table.userId, table.createdAt),
  ],
);

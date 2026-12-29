import { churchTable } from '@sundae/app-churches/db';
import { userTable } from '@sundae/app-users/db';
import { date, pgTable, primaryKey, text } from 'drizzle-orm/pg-core';

export const plannerUnavailableTable = pgTable(
  'planner_unavailable',
  {
    churchId: text('church_id')
      .notNull()
      .references(() => churchTable.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => userTable.id, { onDelete: 'cascade' }),
    date: date('date').notNull(),
  },
  (table) => [primaryKey({ columns: [table.churchId, table.userId, table.date] })],
);

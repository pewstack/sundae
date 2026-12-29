import { churchTable } from '@sundae/app-churches/db';
import { userTable } from '@sundae/app-users/db';
import { pgTable, primaryKey, text, uniqueIndex } from 'drizzle-orm/pg-core';

export const plannerCalendarTable = pgTable(
  'planner_calendar',
  {
    churchId: text('church_id')
      .notNull()
      .references(() => churchTable.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => userTable.id, { onDelete: 'cascade' }),
    membership: text('membership').notNull(),
    locale: text('locale').notNull(),
    digest: text('digest').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.churchId, table.userId] }),
    uniqueIndex('planner_calendar_digest_idx').on(table.digest),
  ],
);

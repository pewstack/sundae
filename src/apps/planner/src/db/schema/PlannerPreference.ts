import { churchTable } from '@sundae/app-churches/db';
import { userTable } from '@sundae/app-users/db';
import { jsonb, pgTable, primaryKey, text } from 'drizzle-orm/pg-core';
import type { NotificationPreferences } from '../../contracts';

export const plannerPreferenceTable = pgTable(
  'planner_preference',
  {
    churchId: text('church_id')
      .notNull()
      .references(() => churchTable.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => userTable.id, { onDelete: 'cascade' }),
    membership: text('membership').notNull(),
    settings: jsonb('settings').$type<NotificationPreferences>().notNull(),
  },
  (table) => [primaryKey({ columns: [table.churchId, table.userId] })],
);

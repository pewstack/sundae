import { churchTable } from '@sundae/app-churches/db';
import { userTable } from '@sundae/app-users/db';
import { jsonb, pgTable, primaryKey, text } from 'drizzle-orm/pg-core';
import type { Preferences } from '../../contracts';

export const songPreferencesTable = pgTable(
  'song_preferences',
  {
    churchId: text('church_id')
      .notNull()
      .references(() => churchTable.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => userTable.id, { onDelete: 'cascade' }),
    preferences: jsonb('preferences').$type<Preferences>().notNull(),
  },
  (table) => [primaryKey({ columns: [table.churchId, table.userId] })],
);

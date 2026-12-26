import { churchTable } from '@sundae/app-churches/db';
import { userTable } from '@sundae/app-users/db';
import { jsonb, pgTable, primaryKey, text } from 'drizzle-orm/pg-core';
import type { AvailabilitySettings } from '../../contracts';

export const plannerAvailabilityTable = pgTable(
  'planner_availability',
  {
    churchId: text('church_id')
      .notNull()
      .references(() => churchTable.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => userTable.id, { onDelete: 'cascade' }),
    membership: text('membership').notNull(),
    version: text('version').notNull(),
    settings: jsonb('settings').$type<AvailabilitySettings>().notNull(),
  },
  (table) => [primaryKey({ columns: [table.churchId, table.userId] })],
);

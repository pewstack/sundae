import { churchTable } from '@sundae/app-churches/db';
import { userTable } from '@sundae/app-users/db';
import { jsonb, pgTable, text, uniqueIndex } from 'drizzle-orm/pg-core';

export const plannerPresetTable = pgTable(
  'planner_preset',
  {
    id: text('id').primaryKey(),
    churchId: text('church_id')
      .notNull()
      .references(() => churchTable.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => userTable.id, { onDelete: 'cascade' }),
    membership: text('membership').notNull(),
    name: text('name').notNull(),
    definition: jsonb('definition').notNull(),
  },
  (table) => [
    uniqueIndex('planner_preset_name_idx').on(
      table.churchId,
      table.userId,
      table.membership,
      table.name,
    ),
  ],
);

import { sql } from 'drizzle-orm';
import { integer, pgTable, primaryKey, text, uniqueIndex } from 'drizzle-orm/pg-core';
import { churchTable } from './Church';

export const churchTeamTable = pgTable(
  'church_team',
  {
    churchId: text('church_id')
      .notNull()
      .references(() => churchTable.id, { onDelete: 'cascade' }),
    id: text('id').notNull(),
    name: text('name').notNull(),
    version: integer('version').default(1).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.churchId, table.id] }),
    uniqueIndex('church_team_name_idx').on(table.churchId, sql`lower(${table.name})`),
  ],
);

import { churchTable } from '@sundae/app-churches/db';
import { integer, pgTable, primaryKey, text } from 'drizzle-orm/pg-core';

export const plannerAssetTable = pgTable(
  'planner_asset',
  {
    churchId: text('church_id')
      .notNull()
      .references(() => churchTable.id, { onDelete: 'cascade' }),
    id: text('id').notNull(),
    title: text('title').notNull(),
    latest: integer('latest').notNull(),
  },
  (table) => [primaryKey({ columns: [table.churchId, table.id] })],
);

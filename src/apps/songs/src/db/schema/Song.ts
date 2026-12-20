import { churchTable } from '@sundae/app-churches/db';
import { boolean, integer, pgTable, primaryKey, text } from 'drizzle-orm/pg-core';

export const songTable = pgTable(
  'song',
  {
    churchId: text('church_id')
      .notNull()
      .references(() => churchTable.id, { onDelete: 'cascade' }),
    id: text('id').notNull(),
    title: text('title').notNull(),
    writer: text('writer').notNull(),
    artist: text('artist').notNull(),
    language: text('language').notNull(),
    credits: text('credits').notNull(),
    source: text('source').notNull(),
    archived: boolean('archived').default(false).notNull(),
    version: integer('version').default(1).notNull(),
  },
  (table) => [primaryKey({ columns: [table.churchId, table.id] })],
);

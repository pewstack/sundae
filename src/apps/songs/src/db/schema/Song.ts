import { churchTable } from '@sundae/app-churches/db';
import { boolean, index, integer, pgTable, primaryKey, text } from 'drizzle-orm/pg-core';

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
    ccli: text('ccli').default('').notNull(),
    source: text('source').notNull(),
    archived: boolean('archived').default(false).notNull(),
    version: integer('version').default(1).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.churchId, table.id] }),
    // The library browses one church in title order, apart from its archived songs.
    index('song_library_idx').on(table.churchId, table.archived, table.title),
  ],
);

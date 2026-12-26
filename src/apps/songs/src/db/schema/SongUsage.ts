import { date, foreignKey, index, integer, pgTable, primaryKey, text } from 'drizzle-orm/pg-core';
import type { Key } from '../../Chart';
import { songRevisionTable } from './SongRevision';

// Actual occurrences are independent of collections. The revision fixes the title and writers.
export const songUsageTable = pgTable(
  'song_usage',
  {
    churchId: text('church_id').notNull(),
    id: text('id').notNull(),
    revisionId: text('revision_id').notNull(),
    version: integer('version').default(1).notNull(),
    date: date('date').notNull(),
    key: text('key').$type<Key>().notNull(),
    printed: integer('printed').notNull(),
    projected: integer('projected').notNull(),
    recorded: integer('recorded').notNull(),
    translated: integer('translated').notNull(),
    source: text('source').notNull(),
    credits: text('credits').notNull(),
    ccli: text('ccli').notNull(),
  },
  (table) => [
    primaryKey({ name: 'song_usage_pk', columns: [table.churchId, table.id] }),
    foreignKey({
      name: 'song_usage_revision_fk',
      columns: [table.churchId, table.revisionId],
      foreignColumns: [songRevisionTable.churchId, songRevisionTable.id],
    }).onDelete('cascade'),
    index('song_usage_date_idx').on(table.churchId, table.date),
    index('song_usage_revision_idx').on(table.churchId, table.revisionId),
  ],
);

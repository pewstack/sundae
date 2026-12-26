import { userTable } from '@sundae/app-users/db';
import { sql } from 'drizzle-orm';
import {
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
} from 'drizzle-orm/pg-core';
import type { SongFields } from '../../contracts';
import { songArrangementTable } from './SongArrangement';

// Revisions snapshot the credits and title too. Neither a rename nor an account deletion
// changes a musician's printed part or a collection prepared from an earlier publication.
export const songRevisionTable = pgTable(
  'song_revision',
  {
    churchId: text('church_id').notNull(),
    id: text('id').notNull(),
    arrangementId: text('arrangement_id').notNull(),
    revision: integer('revision').notNull(),
    fields: jsonb('fields').$type<SongFields>().notNull(),
    // Credits and lyrics folded by `searchText`, so Postgres matches what the musician typed.
    search: text('search').notNull(),
    tags: text('tags').array().default([]).notNull(),
    authorId: text('author_id').references(() => userTable.id, { onDelete: 'set null' }),
    publishedBy: text('published_by').notNull(),
    publishedAt: timestamp('published_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.churchId, table.id] }),
    foreignKey({
      name: 'song_revision_arrangement_fk',
      columns: [table.churchId, table.arrangementId],
      foreignColumns: [songArrangementTable.churchId, songArrangementTable.id],
    }).onDelete('cascade'),
    unique('song_revision_number_key').on(table.churchId, table.arrangementId, table.revision),
    // Trigrams keep a partial-word search off a sequential scan of every lyric.
    index('song_revision_search_idx').using('gin', sql`${table.search} gin_trgm_ops`),
  ],
);

import { sql } from 'drizzle-orm';
import { foreignKey, integer, pgTable, primaryKey, text, uniqueIndex } from 'drizzle-orm/pg-core';
import { songTable } from './Song';

export const songArrangementTable = pgTable(
  'song_arrangement',
  {
    churchId: text('church_id').notNull(),
    id: text('id').notNull(),
    songId: text('song_id').notNull(),
    name: text('name').notNull(),
    revision: integer('revision').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.churchId, table.id] }),
    foreignKey({
      name: 'song_arrangement_song_fk',
      columns: [table.churchId, table.songId],
      foreignColumns: [songTable.churchId, songTable.id],
    }).onDelete('cascade'),
    uniqueIndex('song_arrangement_name_idx').on(
      table.churchId,
      table.songId,
      sql`lower(${table.name})`,
    ),
  ],
);

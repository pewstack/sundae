import { foreignKey, integer, pgTable, primaryKey, text, unique } from 'drizzle-orm/pg-core';
import type { Key } from '../../Chart';
import { songRevisionTable } from './SongRevision';
import { songSetlistTable } from './SongSetlist';

export const songSetEntryTable = pgTable(
  'song_set_entry',
  {
    churchId: text('church_id').notNull(),
    id: text('id').notNull(),
    setId: text('set_id').notNull(),
    revisionId: text('revision_id').notNull(),
    key: text('key').$type<Key>().notNull(),
    position: integer('position').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.churchId, table.id] }),
    foreignKey({
      name: 'song_set_entry_set_fk',
      columns: [table.churchId, table.setId],
      foreignColumns: [songSetlistTable.churchId, songSetlistTable.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'song_set_entry_revision_fk',
      columns: [table.churchId, table.revisionId],
      foreignColumns: [songRevisionTable.churchId, songRevisionTable.id],
    }),
    unique('song_set_entry_position_key').on(table.churchId, table.setId, table.position),
  ],
);

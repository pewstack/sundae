import {
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  unique,
} from 'drizzle-orm/pg-core';
import type { Key } from '../../Chart';
import { songCollectionTable } from './SongCollection';
import { songRevisionTable } from './SongRevision';

export const songCollectionEntryTable = pgTable(
  'song_collection_entry',
  {
    churchId: text('church_id').notNull(),
    id: text('id').notNull(),
    collectionId: text('collection_id').notNull(),
    revisionId: text('revision_id').notNull(),
    key: text('key').$type<Key>().notNull(),
    position: integer('position').notNull(),
    sequence: jsonb('sequence').$type<readonly number[]>(),
  },
  (table) => [
    primaryKey({ columns: [table.churchId, table.id] }),
    foreignKey({
      name: 'song_collection_entry_collection_fk',
      columns: [table.churchId, table.collectionId],
      foreignColumns: [songCollectionTable.churchId, songCollectionTable.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'song_collection_entry_revision_fk',
      columns: [table.churchId, table.revisionId],
      foreignColumns: [songRevisionTable.churchId, songRevisionTable.id],
    }),
    unique('song_collection_entry_position_key').on(
      table.churchId,
      table.collectionId,
      table.position,
    ),
    // Collections join their entries by revision, and a publication rechecks its appearances.
    index('song_collection_entry_revision_idx').on(table.churchId, table.revisionId),
  ],
);

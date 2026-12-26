import { userTable } from '@sundae/app-users/db';
import { foreignKey, integer, pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core';
import { songCollectionTable } from './SongCollection';

// One short-lived cursor per shared collection. Never store a reader's display or marks here.
export const songSessionTable = pgTable(
  'song_session',
  {
    churchId: text('church_id').notNull(),
    collectionId: text('collection_id').notNull(),
    version: integer('version').notNull(),
    id: text('id').notNull(),
    leaderId: text('leader_id')
      .notNull()
      .references(() => userTable.id, { onDelete: 'cascade' }),
    serial: integer('serial').notNull(),
    entryId: text('entry_id').notNull(),
    occurrence: integer('occurrence'),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    primaryKey({ name: 'song_session_pk', columns: [table.churchId, table.collectionId] }),
    foreignKey({
      name: 'song_session_collection_fk',
      columns: [table.churchId, table.collectionId],
      foreignColumns: [songCollectionTable.churchId, songCollectionTable.id],
    }).onDelete('cascade'),
  ],
);

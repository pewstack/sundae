import { foreignKey, index, jsonb, pgTable, primaryKey, text } from 'drizzle-orm/pg-core';
import type { SongAttachment } from '../../contracts';
import { songRevisionTable } from './SongRevision';

export const songAttachmentTable = pgTable(
  'song_attachment',
  {
    churchId: text('church_id').notNull(),
    id: text('id').notNull(),
    revisionId: text('revision_id').notNull(),
    name: text('name').notNull(),
    key: text('key').$type<SongAttachment['key']>(),
    source: jsonb('source').$type<SongAttachment['source']>().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.churchId, table.id] }),
    foreignKey({
      name: 'song_attachment_revision_fk',
      columns: [table.churchId, table.revisionId],
      foreignColumns: [songRevisionTable.churchId, songRevisionTable.id],
    }).onDelete('cascade'),
    index('song_attachment_revision_idx').on(table.churchId, table.revisionId),
  ],
);

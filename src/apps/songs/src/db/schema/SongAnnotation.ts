import { userTable } from '@sundae/app-users/db';
import { foreignKey, jsonb, pgTable, primaryKey, text } from 'drizzle-orm/pg-core';
import type { Mark } from '../../Annotations';
import { songAttachmentTable } from './SongAttachment';
import { songRevisionTable } from './SongRevision';

export const songAnnotationTable = pgTable(
  'song_annotation',
  {
    churchId: text('church_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => userTable.id, { onDelete: 'cascade' }),
    revisionId: text('revision_id').notNull(),
    id: text('id').notNull(),
    attachmentId: text('attachment_id'),
    token: text('token').notNull(),
    mark: jsonb('mark').$type<Mark>().notNull(),
  },
  (table) => [
    primaryKey({
      name: 'song_annotation_pk',
      columns: [table.churchId, table.userId, table.revisionId, table.id],
    }),
    foreignKey({
      name: 'song_annotation_revision_fk',
      columns: [table.churchId, table.revisionId],
      foreignColumns: [songRevisionTable.churchId, songRevisionTable.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'song_annotation_attachment_fk',
      columns: [table.churchId, table.attachmentId],
      foreignColumns: [songAttachmentTable.churchId, songAttachmentTable.id],
    }).onDelete('cascade'),
  ],
);

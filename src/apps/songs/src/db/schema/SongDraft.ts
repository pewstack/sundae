import { churchTable } from '@sundae/app-churches/db';
import { userTable } from '@sundae/app-users/db';
import { index, integer, jsonb, pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core';
import type { SongFields } from '../../contracts';

export const songDraftTable = pgTable(
  'song_draft',
  {
    churchId: text('church_id')
      .notNull()
      .references(() => churchTable.id, { onDelete: 'cascade' }),
    id: text('id').notNull(),
    authorId: text('author_id')
      .notNull()
      .references(() => userTable.id, { onDelete: 'cascade' }),
    fields: jsonb('fields').$type<SongFields>().notNull(),
    version: integer('version').default(1).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    primaryKey({ columns: [table.churchId, table.id] }),
    index('song_draft_author_idx').on(table.churchId, table.authorId),
  ],
);

import { churchTable } from '@sundae/app-churches/db';
import { integer, pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core';

export const songSetlistTable = pgTable(
  'song_setlist',
  {
    churchId: text('church_id')
      .notNull()
      .references(() => churchTable.id, { onDelete: 'cascade' }),
    id: text('id').notNull(),
    title: text('title').notNull(),
    version: integer('version').default(1).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [primaryKey({ columns: [table.churchId, table.id] })],
);

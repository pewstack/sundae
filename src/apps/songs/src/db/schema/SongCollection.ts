import { churchTable } from '@sundae/app-churches/db';
import { userTable } from '@sundae/app-users/db';
import { boolean, integer, pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core';

export const songCollectionTable = pgTable(
  'song_collection',
  {
    churchId: text('church_id')
      .notNull()
      .references(() => churchTable.id, { onDelete: 'cascade' }),
    id: text('id').notNull(),
    // Keep public rehearsals available if the creator deletes their account.
    ownerId: text('owner_id').references(() => userTable.id, { onDelete: 'set null' }),
    isPublic: boolean('is_public').default(false).notNull(),
    isLocked: boolean('is_locked').default(false).notNull(),
    title: text('title').notNull(),
    version: integer('version').default(1).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [primaryKey({ columns: [table.churchId, table.id] })],
);

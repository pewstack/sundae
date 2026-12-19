import { userTable } from '@sundae/app-users/db';
import { index, pgTable, text, timestamp, unique } from 'drizzle-orm/pg-core';
import { churchTable } from './Church';

export const churchMemberTable = pgTable(
  'church_member',
  {
    id: text('id').primaryKey(),
    churchId: text('church_id')
      .notNull()
      .references(() => churchTable.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => userTable.id, { onDelete: 'cascade' }),
    role: text('role').default('member').notNull(),
    createdAt: timestamp('created_at', { mode: 'date' }).defaultNow().notNull(),
  },
  (table) => [
    index('church_member_church_id_idx').on(table.churchId),
    index('church_member_user_id_idx').on(table.userId),
    unique('church_member_church_id_user_id_key').on(table.churchId, table.userId),
  ],
);

import { userTable } from '@sundae/app-users/db';
import { index, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { organizationTable } from './Organization';

// Named for what it holds: `member` alone reads ambiguously beside
// `church_member`. Better Auth is told the name through `modelName`.
export const organizationMemberTable = pgTable(
  'organization_member',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organizationTable.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => userTable.id, { onDelete: 'cascade' }),
    role: text('role').default('member').notNull(),
    createdAt: timestamp('created_at', { mode: 'date' }).defaultNow().notNull(),
  },
  (table) => [
    index('organization_member_organization_id_idx').on(table.organizationId),
    index('organization_member_user_id_idx').on(table.userId),
  ],
);

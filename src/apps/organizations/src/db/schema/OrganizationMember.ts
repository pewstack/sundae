import { userTable } from '@sundae/app-users/db';
import { sql } from 'drizzle-orm';
import { index, pgTable, text, timestamp, unique, uniqueIndex } from 'drizzle-orm/pg-core';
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
    // One membership per user per organization; a user may hold as many
    // memberships as there are organizations
    unique('organization_member_organization_id_user_id_key').on(
      table.organizationId,
      table.userId,
    ),
    // An organization has exactly one owner, enforced where it cannot drift
    uniqueIndex('organization_member_owner_key')
      .on(table.organizationId)
      .where(sql`${table.role} = 'owner'`),
  ],
);

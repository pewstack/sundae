import { index, pgTable, text, timestamp, unique } from 'drizzle-orm/pg-core';
import { organizationTable } from './Organization';

// Custom roles an organization defines for itself, beyond the built-in owner,
// admin and member. Better Auth's dynamic access control reads this table and
// merges each row into the role of the same name, so a row named `member`
// is what makes the default member role configurable.
export const organizationRoleTable = pgTable(
  'organization_role',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organizationTable.id, { onDelete: 'cascade' }),
    role: text('role').notNull(),
    // A `PermissionSet` as JSON: resource key to the actions it allows
    permission: text('permission').notNull(),
    createdAt: timestamp('created_at', { mode: 'date' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { mode: 'date' }).$onUpdate(() => new Date()),
  },
  (table) => [
    index('organization_role_organization_id_idx').on(table.organizationId),
    unique('organization_role_organization_id_role_key').on(table.organizationId, table.role),
  ],
);

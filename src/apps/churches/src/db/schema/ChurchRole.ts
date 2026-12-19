import { index, pgTable, text, timestamp, unique } from 'drizzle-orm/pg-core';
import { churchTable } from './Church';

// Custom roles a church defines for itself, beyond the built-in admin and
// member. The same shape as `organization_role`, so one grant format and one
// rule decide both levels. A row named `member` configures the default role.
export const churchRoleTable = pgTable(
  'church_role',
  {
    id: text('id').primaryKey(),
    churchId: text('church_id')
      .notNull()
      .references(() => churchTable.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    // A `PermissionSet` as JSON: resource key to the actions it allows
    permission: text('permission').notNull(),
    createdAt: timestamp('created_at', { mode: 'date' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { mode: 'date' }).$onUpdate(() => new Date()),
  },
  (table) => [
    index('church_role_church_id_idx').on(table.churchId),
    unique('church_role_church_id_name_key').on(table.churchId, table.name),
  ],
);

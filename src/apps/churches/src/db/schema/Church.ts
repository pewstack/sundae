import { organizationTable } from '@sundae/app-organizations/db';
import { index, pgTable, text, timestamp, unique } from 'drizzle-orm/pg-core';

// Churches sit below the organization: an organization groups the churches it
// runs, and each church keeps its own members, apps and data.
export const churchTable = pgTable(
  'church',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organizationTable.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    slug: text('slug').notNull(),
    logo: text('logo'),
    // Service plans belong to a local date and time, so the church carries its own zone
    timezone: text('timezone').default('UTC').notNull(),
    createdAt: timestamp('created_at', { mode: 'date' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { mode: 'date' })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index('church_organization_id_idx').on(table.organizationId),
    unique('church_organization_id_slug_key').on(table.organizationId, table.slug),
  ],
);

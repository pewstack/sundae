import { pgTable, text, timestamp } from 'drizzle-orm/pg-core';

// Organization plugin tables (multi-tenancy): organizations are tenants and
// members hold a role within one. A user may belong to as many as they like.
// https://www.better-auth.com/docs/plugins/organization
export const organizationTable = pgTable('organization', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  logo: text('logo'),
  metadata: text('metadata'),
  createdAt: timestamp('created_at', { mode: 'date' }).defaultNow().notNull(),
});

import { pgTable, text, timestamp } from 'drizzle-orm/pg-core';

// Organization plugin tables (multi-tenancy): organizations are tenants,
// members hold a role within an organization, teams group members within one.
// https://www.better-auth.com/docs/plugins/organization
export const organizationTable = pgTable('organization', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  logo: text('logo'),
  metadata: text('metadata'),
  createdAt: timestamp('created_at', { mode: 'date' }).defaultNow().notNull(),
});

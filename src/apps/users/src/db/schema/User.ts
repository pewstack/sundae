import { boolean, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

// Keep names and columns in sync with
// https://www.better-auth.com/docs/concepts/database#core-schema
export const userTable = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  // Only used to choose a landing page. Membership is checked again on every visit.
  lastOrganizationId: text('last_organization_id'),
  lastChurchId: text('last_church_id'),
  createdAt: timestamp('created_at', { mode: 'date' }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { mode: 'date' }).defaultNow().notNull(),
});

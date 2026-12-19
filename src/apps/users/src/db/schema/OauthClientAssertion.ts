import { pgTable, text, timestamp } from 'drizzle-orm/pg-core';

// Client assertions already seen, so one cannot be replayed before it expires.
export const oauthClientAssertionTable = pgTable('oauth_client_assertion', {
  id: text('id').primaryKey(),
  expiresAt: timestamp('expires_at', { mode: 'date' }).notNull(),
});

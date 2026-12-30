import { pgTable, text, timestamp } from 'drizzle-orm/pg-core';

// Signing keys for the JWT plugin. The OAuth provider signs access tokens with
// them, and a resource server verifies against the same key set.
export const jwksTable = pgTable('jwks', {
  id: text('id').primaryKey(),
  publicKey: text('public_key').notNull(),
  privateKey: text('private_key').notNull(),
  createdAt: timestamp('created_at', { mode: 'date' }).notNull(),
  expiresAt: timestamp('expires_at', { mode: 'date' }),
  alg: text('alg'),
  crv: text('crv'),
});

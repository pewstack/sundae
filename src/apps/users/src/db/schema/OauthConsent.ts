import { index, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { oauthClientTable } from './OauthClient';
import { userTable } from './User';

// What a user agreed a client may do on their behalf. This row is what the
// connected clients setting lists, and deleting it is what revoking means.
export const oauthConsentTable = pgTable(
  'oauth_consent',
  {
    id: text('id').primaryKey(),
    clientId: text('client_id')
      .notNull()
      .references(() => oauthClientTable.clientId, { onDelete: 'cascade' }),
    userId: text('user_id').references(() => userTable.id, { onDelete: 'cascade' }),
    referenceId: text('reference_id'),
    resources: text('resources').array(),
    requestedUserInfoClaims: text('requested_user_info_claims').array(),
    scopes: text('scopes').array().notNull(),
    createdAt: timestamp('created_at', { mode: 'date' }),
    updatedAt: timestamp('updated_at', { mode: 'date' }),
  },
  (table) => [
    index('oauth_consent_client_id_idx').on(table.clientId),
    index('oauth_consent_user_id_idx').on(table.userId),
  ],
);

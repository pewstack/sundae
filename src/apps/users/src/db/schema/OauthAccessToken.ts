import { index, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { oauthClientTable } from './OauthClient';
import { oauthRefreshTokenTable } from './OauthRefreshToken';
import { sessionTable } from './Session';
import { userTable } from './User';

// An access token issued to an OAuth client, bound to the resource it may
// call. Better Auth owns every column, so recent activity is read from the
// newest token rather than from a column of this deployment's own.
export const oauthAccessTokenTable = pgTable(
  'oauth_access_token',
  {
    id: text('id').primaryKey(),
    token: text('token').unique(),
    clientId: text('client_id')
      .notNull()
      .references(() => oauthClientTable.clientId, { onDelete: 'cascade' }),
    sessionId: text('session_id').references(() => sessionTable.id, { onDelete: 'set null' }),
    userId: text('user_id').references(() => userTable.id, { onDelete: 'cascade' }),
    referenceId: text('reference_id'),
    authorizationCodeId: text('authorization_code_id'),
    resources: text('resources').array(),
    requestedUserInfoClaims: text('requested_user_info_claims').array(),
    refreshId: text('refresh_id').references(() => oauthRefreshTokenTable.id, {
      onDelete: 'cascade',
    }),
    expiresAt: timestamp('expires_at', { mode: 'date' }),
    createdAt: timestamp('created_at', { mode: 'date' }),
    revoked: timestamp('revoked', { mode: 'date' }),
    confirmation: jsonb('confirmation'),
    scopes: text('scopes').array().notNull(),
  },
  (table) => [
    index('oauth_access_token_client_id_idx').on(table.clientId),
    index('oauth_access_token_session_id_idx').on(table.sessionId),
    index('oauth_access_token_user_id_idx').on(table.userId),
    index('oauth_access_token_authorization_code_id_idx').on(table.authorizationCodeId),
    index('oauth_access_token_refresh_id_idx').on(table.refreshId),
  ],
);

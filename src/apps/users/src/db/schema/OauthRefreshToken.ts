import { index, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { oauthClientTable } from './OauthClient';
import { sessionTable } from './Session';
import { userTable } from './User';

// A refresh token issued to an OAuth client. Deleting the row ends the
// client's ability to mint new access tokens.
export const oauthRefreshTokenTable = pgTable(
  'oauth_refresh_token',
  {
    id: text('id').primaryKey(),
    token: text('token').notNull().unique(),
    clientId: text('client_id')
      .notNull()
      .references(() => oauthClientTable.clientId, { onDelete: 'cascade' }),
    sessionId: text('session_id').references(() => sessionTable.id, { onDelete: 'set null' }),
    userId: text('user_id')
      .notNull()
      .references(() => userTable.id, { onDelete: 'cascade' }),
    referenceId: text('reference_id'),
    authorizationCodeId: text('authorization_code_id'),
    resources: text('resources').array(),
    requestedUserInfoClaims: text('requested_user_info_claims').array(),
    expiresAt: timestamp('expires_at', { mode: 'date' }),
    createdAt: timestamp('created_at', { mode: 'date' }),
    revoked: timestamp('revoked', { mode: 'date' }),
    rotatedAt: timestamp('rotated_at', { mode: 'date' }),
    rotationReplayResponse: text('rotation_replay_response'),
    rotationReplayExpiresAt: timestamp('rotation_replay_expires_at', { mode: 'date' }),
    authTime: timestamp('auth_time', { mode: 'date' }),
    confirmation: jsonb('confirmation'),
    scopes: text('scopes').array().notNull(),
  },
  (table) => [
    index('oauth_refresh_token_client_id_idx').on(table.clientId),
    index('oauth_refresh_token_session_id_idx').on(table.sessionId),
    index('oauth_refresh_token_user_id_idx').on(table.userId),
    index('oauth_refresh_token_authorization_code_id_idx').on(table.authorizationCodeId),
  ],
);

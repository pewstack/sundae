import { index, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { oauthClientTable } from './OauthClient';
import { oauthResourceTable } from './OauthResource';

// Which resources a client may ask for tokens against.
export const oauthClientResourceTable = pgTable(
  'oauth_client_resource',
  {
    id: text('id').primaryKey(),
    clientId: text('client_id')
      .notNull()
      .references(() => oauthClientTable.clientId, { onDelete: 'cascade' }),
    resourceId: text('resource_id')
      .notNull()
      .references(() => oauthResourceTable.identifier, { onDelete: 'cascade' }),
    metadata: jsonb('metadata'),
    createdAt: timestamp('created_at', { mode: 'date' }),
  },
  (table) => [
    index('oauth_client_resource_client_id_idx').on(table.clientId),
    index('oauth_client_resource_resource_id_idx').on(table.resourceId),
  ],
);

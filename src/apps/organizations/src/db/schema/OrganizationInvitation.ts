import { userTable } from '@sundae/app-users/db';
import { index, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { organizationTable } from './Organization';

export const organizationInvitationTable = pgTable(
  'organization_invitation',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organizationTable.id, { onDelete: 'cascade' }),
    email: text('email').notNull(),
    role: text('role'),
    teamId: text('team_id'),
    status: text('status').default('pending').notNull(),
    expiresAt: timestamp('expires_at', { mode: 'date' }).notNull(),
    createdAt: timestamp('created_at', { mode: 'date' }).defaultNow().notNull(),
    inviterId: text('inviter_id')
      .notNull()
      .references(() => userTable.id, { onDelete: 'cascade' }),
  },
  (table) => [
    index('organization_invitation_organization_id_idx').on(table.organizationId),
    index('organization_invitation_email_idx').on(table.email),
  ],
);

import { churchTable } from '@sundae/app-churches/db';
import { userTable } from '@sundae/app-users/db';
import { boolean, index, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import type { HouseholdMode } from '../../contracts';

export const plannerHouseholdTable = pgTable(
  'planner_household',
  {
    id: text('id').primaryKey(),
    churchId: text('church_id')
      .notNull()
      .references(() => churchTable.id, { onDelete: 'cascade' }),
    owner: text('owner')
      .notNull()
      .references(() => userTable.id, { onDelete: 'cascade' }),
    membership: text('membership').notNull(),
    partner: text('partner').references(() => userTable.id, { onDelete: 'cascade' }),
    partnerMembership: text('partner_membership'),
    mode: text('mode').$type<HouseholdMode>().notNull(),
    confirmed: boolean('confirmed').notNull().default(false),
    expires: timestamp('expires', { withTimezone: true }).notNull(),
  },
  (table) => [
    index('planner_household_owner_idx').on(table.churchId, table.owner),
    index('planner_household_partner_idx').on(table.churchId, table.partner),
  ],
);

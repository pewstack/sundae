import { churchTable } from '@sundae/app-churches/db';
import { userTable } from '@sundae/app-users/db';
import { index, jsonb, pgTable, text, uniqueIndex } from 'drizzle-orm/pg-core';
import type { DeviceSubscription } from '../../contracts';

export const plannerDeviceTable = pgTable(
  'planner_device',
  {
    id: text('id').primaryKey(),
    churchId: text('church_id')
      .notNull()
      .references(() => churchTable.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => userTable.id, { onDelete: 'cascade' }),
    membership: text('membership').notNull(),
    endpoint: text('endpoint').notNull(),
    keys: jsonb('keys').$type<DeviceSubscription['keys']>().notNull(),
  },
  (table) => [
    uniqueIndex('planner_device_endpoint_idx').on(table.churchId, table.endpoint),
    index('planner_device_account_idx').on(table.churchId, table.userId),
  ],
);

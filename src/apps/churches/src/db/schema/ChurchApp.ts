import { userTable } from '@sundae/app-users/db';
import { boolean, index, jsonb, pgTable, text, timestamp, unique } from 'drizzle-orm/pg-core';
import { churchTable } from './Church';

// Which apps a church runs. One row per app the church has ever been offered,
// so settings and the audit trail survive switching an app off and on again.
// Required apps are never recorded here: every church runs them.
export const churchAppTable = pgTable(
  'church_app',
  {
    id: text('id').primaryKey(),
    churchId: text('church_id')
      .notNull()
      .references(() => churchTable.id, { onDelete: 'cascade' }),
    // Holds an `AppDefinition` identifier. Apps ship as code rather than rows,
    // so a row left behind by an uninstalled package is ignored, not fatal
    appId: text('app_id').notNull(),
    enabled: boolean('enabled').default(false).notNull(),
    // Reserved for per-church app configuration, so the first setting needs no migration
    settings: jsonb('settings'),
    enabledAt: timestamp('enabled_at', { mode: 'date' }),
    enabledBy: text('enabled_by').references(() => userTable.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { mode: 'date' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { mode: 'date' })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index('church_app_church_id_idx').on(table.churchId),
    unique('church_app_church_id_app_id_key').on(table.churchId, table.appId),
  ],
);

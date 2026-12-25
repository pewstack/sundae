import { churchTable } from '@sundae/app-churches/db';
import { integer, jsonb, pgTable, primaryKey, text } from 'drizzle-orm/pg-core';
import type { CommunicationRule } from '../../contracts';

export const plannerCommunicationRuleTable = pgTable(
  'planner_communication_rule',
  {
    churchId: text('church_id')
      .notNull()
      .references(() => churchTable.id, { onDelete: 'cascade' }),
    // An empty team ID configures custom positions without a ministry.
    teamId: text('team_id').notNull(),
    version: integer('version').notNull(),
    settings: jsonb('settings').$type<Omit<CommunicationRule, 'teamId' | 'version'>>().notNull(),
    userId: text('user_id').notNull(),
    membership: text('membership').notNull(),
  },
  (table) => [primaryKey({ columns: [table.churchId, table.teamId] })],
);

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
    settings: jsonb('settings')
      .$type<Omit<CommunicationRule, 'teamId' | 'version' | 'declines'>>()
      .notNull(),
    userId: text('user_id').notNull(),
    membership: text('membership').notNull(),
    // Request-only coordinators can edit reminders without taking over signup authority.
    declinePolicy: jsonb('decline_policy').$type<{
      userId: string;
      membership: string;
      mode: 'reopen' | 'notify' | 'refill';
      // The rule version that authorized this policy. Existing policies count as version zero.
      version?: number;
    }>(),
  },
  (table) => [primaryKey({ columns: [table.churchId, table.teamId] })],
);

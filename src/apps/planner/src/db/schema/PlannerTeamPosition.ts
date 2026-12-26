import { churchTeamTable } from '@sundae/app-churches/db';
import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  integer,
  pgTable,
  primaryKey,
  text,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const plannerTeamPositionTable = pgTable(
  'planner_team_position',
  {
    churchId: text('church_id').notNull(),
    teamId: text('team_id').notNull(),
    id: text('id').notNull(),
    name: text('name').notNull(),
    needed: integer('needed').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.churchId, table.teamId, table.id] }),
    foreignKey({
      name: 'planner_team_position_team_fk',
      columns: [table.churchId, table.teamId],
      foreignColumns: [churchTeamTable.churchId, churchTeamTable.id],
    }).onDelete('cascade'),
    uniqueIndex('planner_team_position_name_idx').on(
      table.churchId,
      table.teamId,
      sql`lower(${table.name})`,
    ),
    check('planner_team_position_needed', sql`${table.needed} between 1 and 100`),
  ],
);

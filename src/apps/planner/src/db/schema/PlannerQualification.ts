import { churchTeamMemberTable } from '@sundae/app-churches/db';
import { foreignKey, index, pgTable, primaryKey, text } from 'drizzle-orm/pg-core';
import { plannerTeamPositionTable } from './PlannerTeamPosition';

export const plannerQualificationTable = pgTable(
  'planner_qualification',
  {
    churchId: text('church_id').notNull(),
    teamId: text('team_id').notNull(),
    userId: text('user_id').notNull(),
    positionId: text('position_id').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.churchId, table.teamId, table.userId, table.positionId] }),
    foreignKey({
      name: 'planner_qualification_member_fk',
      columns: [table.churchId, table.teamId, table.userId],
      foreignColumns: [
        churchTeamMemberTable.churchId,
        churchTeamMemberTable.teamId,
        churchTeamMemberTable.userId,
      ],
    }).onDelete('cascade'),
    foreignKey({
      name: 'planner_qualification_position_fk',
      columns: [table.churchId, table.teamId, table.positionId],
      foreignColumns: [
        plannerTeamPositionTable.churchId,
        plannerTeamPositionTable.teamId,
        plannerTeamPositionTable.id,
      ],
    }).onDelete('cascade'),
    index('planner_qualification_position_idx').on(table.churchId, table.teamId, table.positionId),
  ],
);

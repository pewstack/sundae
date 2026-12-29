import { churchTeamTable } from '@sundae/app-churches/db';
import { foreignKey, index, pgTable, primaryKey, text } from 'drizzle-orm/pg-core';
import { plannerServiceTypeTable } from './PlannerServiceType';

export const plannerServiceTeamTable = pgTable(
  'planner_service_team',
  {
    churchId: text('church_id').notNull(),
    teamId: text('team_id').notNull(),
    serviceTypeId: text('service_type_id').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.churchId, table.teamId, table.serviceTypeId] }),
    foreignKey({
      name: 'planner_service_team_team_fk',
      columns: [table.churchId, table.teamId],
      foreignColumns: [churchTeamTable.churchId, churchTeamTable.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'planner_service_team_type_fk',
      columns: [table.churchId, table.serviceTypeId],
      foreignColumns: [plannerServiceTypeTable.churchId, plannerServiceTypeTable.id],
    }).onDelete('cascade'),
    index('planner_service_team_type_idx').on(table.churchId, table.serviceTypeId),
  ],
);

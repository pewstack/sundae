import { organizationMemberTable } from '@sundae/app-organizations/db';
import { userTable } from '@sundae/app-users/db';
import { boolean, foreignKey, index, pgTable, primaryKey, text } from 'drizzle-orm/pg-core';
import { churchMemberTable } from './ChurchMember';
import { churchTeamTable } from './ChurchTeam';

export const churchTeamMemberTable = pgTable(
  'church_team_member',
  {
    churchId: text('church_id').notNull(),
    teamId: text('team_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => userTable.id, { onDelete: 'cascade' }),
    organizationMemberId: text('organization_member_id')
      .notNull()
      .references(() => organizationMemberTable.id, { onDelete: 'cascade' }),
    // Inherited church administrators may have no direct membership.
    churchMemberId: text('church_member_id').references(() => churchMemberTable.id, {
      onDelete: 'cascade',
    }),
    active: boolean('active').notNull(),
    leader: boolean('leader').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.churchId, table.teamId, table.userId] }),
    foreignKey({
      name: 'church_team_member_team_fk',
      columns: [table.churchId, table.teamId],
      foreignColumns: [churchTeamTable.churchId, churchTeamTable.id],
    }).onDelete('cascade'),
    index('church_team_member_user_idx').on(table.userId),
    index('church_team_member_org_idx').on(table.organizationMemberId),
    index('church_team_member_church_idx').on(table.churchMemberId),
  ],
);

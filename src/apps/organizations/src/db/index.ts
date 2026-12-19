// Tables owned by this app. The repository-level `drizzle.config.ts` globs
// `src/apps/*/src/db/schema/*.ts`, so `db:generate` picks these up alongside
// every other app and writes one migration history for the whole deployment.
export { organizationTable } from './schema/Organization';
export { organizationInvitationTable } from './schema/OrganizationInvitation';
export { organizationMemberTable } from './schema/OrganizationMember';
export { teamTable } from './schema/Team';
export { teamMemberTable } from './schema/TeamMember';

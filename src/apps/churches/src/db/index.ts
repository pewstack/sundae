// Tables owned by this app. The repository-level `drizzle.config.ts` globs
// `src/apps/*/src/db/schema/*.ts`, so `db:generate` picks these up alongside
// every other app and writes one migration history for the whole deployment.
export { churchTable } from './schema/Church';
export { churchAppTable } from './schema/ChurchApp';
export { churchMemberTable } from './schema/ChurchMember';
export { churchRoleTable } from './schema/ChurchRole';
export { churchTeamTable } from './schema/ChurchTeam';
export { churchTeamMemberTable } from './schema/ChurchTeamMember';

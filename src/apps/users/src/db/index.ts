// Tables owned by this app. The repository-level `drizzle.config.ts` globs
// `src/apps/*/src/db/schema/*.ts`, so `db:generate` picks these up alongside
// every other app and writes one migration history for the whole deployment.
export { accountTable } from './schema/Account';
export { jwksTable } from './schema/Jwks';
export { oauthAccessTokenTable } from './schema/OauthAccessToken';
export { oauthClientTable } from './schema/OauthClient';
export { oauthClientAssertionTable } from './schema/OauthClientAssertion';
export { oauthClientResourceTable } from './schema/OauthClientResource';
export { oauthConsentTable } from './schema/OauthConsent';
export { oauthRefreshTokenTable } from './schema/OauthRefreshToken';
export { oauthResourceTable } from './schema/OauthResource';
export { sessionTable } from './schema/Session';
export { userTable } from './schema/User';
export { verificationTable } from './schema/Verification';

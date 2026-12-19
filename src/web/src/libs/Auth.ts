import { cimd } from '@better-auth/cimd';
import { fetchClientMetadataResource } from '@better-auth/cimd/node';
import { mcp } from '@better-auth/mcp';
import {
  organizationInvitationTable,
  organizationMemberTable,
  organizationRoleTable,
  organizationTable,
} from '@sundae/app-organizations/db';
import {
  accountTable,
  jwksTable,
  oauthAccessTokenTable,
  oauthClientAssertionTable,
  oauthClientResourceTable,
  oauthClientTable,
  oauthConsentTable,
  oauthRefreshTokenTable,
  oauthResourceTable,
  sessionTable,
  userTable,
  verificationTable,
} from '@sundae/app-users/db';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { jwt, organization } from 'better-auth/plugins';
import { db } from '@/libs/DB';
import { Env } from '@/libs/Env';
import { logger } from '@/libs/Logger';
import { mcpResource, MCP_SCOPES } from '@/libs/McpResource';
import { organizationAccessControl, organizationAccessRoles } from '@/libs/OrganizationAccess';
import { getBaseUrl } from '@/utils/Helpers';

export const auth = betterAuth({
  baseURL: getBaseUrl(),
  secret: Env.BETTER_AUTH_SECRET,
  // Session JWTs share the access tokens' signing key, so a resource server
  // checking only issuer and audience could accept one. Nothing mints them.
  disabledPaths: ['/token'],
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema: {
      user: userTable,
      session: sessionTable,
      account: accountTable,
      verification: verificationTable,
      organization: organizationTable,
      member: organizationMemberTable,
      invitation: organizationInvitationTable,
      organizationRole: organizationRoleTable,
      jwks: jwksTable,
      oauthClient: oauthClientTable,
      oauthAccessToken: oauthAccessTokenTable,
      oauthRefreshToken: oauthRefreshTokenTable,
      oauthConsent: oauthConsentTable,
      oauthClientAssertion: oauthClientAssertionTable,
      oauthResource: oauthResourceTable,
      oauthClientResource: oauthClientResourceTable,
    },
  }),
  emailAndPassword: {
    enabled: true,
  },
  session: {
    additionalFields: {
      // Churches sit below the organization, so the plugin cannot track the
      // active one. Apps and data are scoped to it.
      activeChurchId: {
        type: 'string',
        required: false,
        input: false,
      },
    },
  },
  rateLimit: {
    // Better Auth throttles sign-up and sign-in to 3 requests per 10 seconds in
    // production, which the end-to-end suite trips on its own fixtures
    enabled: Env.AUTH_RATE_LIMIT_DISABLED ? false : Env.NODE_ENV === 'production',
  },
  plugins: [
    // Signs the access tokens the MCP endpoint verifies, and publishes the key
    // set it verifies them against
    jwt({ disableSettingJwtHeader: true }),
    // `mcp()` is the OAuth provider itself, so no separate `oauthProvider()`
    // belongs beside it
    mcp({
      loginPage: '/sign-in',
      consentPage: '/consent',
      resource: mcpResource(),
      scopes: [...MCP_SCOPES],
      // A client that loses a refresh response would otherwise burn its token
      // family on the retry; nothing here needs that window
      refreshTokenReuseInterval: 0,
    }),
    // Client ID Metadata Documents, which MCP prefers over dynamic client
    // registration. Without it nobody can register a client unannounced.
    cimd({ fetchClientMetadataResource, metadataProfile: 'mcp-2026-07-28' }),
    organization({
      ac: organizationAccessControl,
      roles: organizationAccessRoles,
      // A tenant defines its own roles beyond owner, admin and member. Each
      // stored role merges into the built-in of the same name, which is how
      // the member role becomes configurable.
      dynamicAccessControl: {
        enabled: true,
        maximumRolesPerOrganization: 50,
      },
      async sendInvitationEmail(data) {
        const inviteLink = `${getBaseUrl()}/accept-invitation/${data.id}`;
        logger.info(
          'Organization invitation created: {inviteeEmail} invited to {organizationName} by {inviterEmail}',
          {
            inviteeEmail: data.email,
            organizationName: data.organization.name,
            inviterEmail: data.inviter.user.email,
            inviteLink,
          },
        );
        await Promise.resolve();
      },
    }),
  ],
});

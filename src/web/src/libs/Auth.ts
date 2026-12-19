import {
  organizationInvitationTable,
  organizationMemberTable,
  organizationRoleTable,
  organizationTable,
} from '@sundae/app-organizations/db';
import { accountTable, sessionTable, userTable, verificationTable } from '@sundae/app-users/db';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { organization } from 'better-auth/plugins';
import { headers } from 'next/headers';
import { cache } from 'react';
import { db } from '@/libs/DB';
import { Env } from '@/libs/Env';
import { logger } from '@/libs/Logger';
import { organizationAccessControl, organizationAccessRoles } from '@/libs/OrganizationAccess';
import { getBaseUrl } from '@/utils/Helpers';

export const auth = betterAuth({
  baseURL: getBaseUrl(),
  secret: Env.BETTER_AUTH_SECRET,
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

/** Shares the session lookup across the layout, church access checks and page in one request. */
export const getSession = cache(
  async () => await auth.api.getSession({ headers: await headers() }),
);

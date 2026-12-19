import {
  organizationInvitationTable,
  organizationMemberTable,
  organizationTable,
  teamMemberTable,
  teamTable,
} from '@sundae/app-organizations/db';
import { accountSchema, sessionSchema, userSchema, verificationSchema } from '@sundae/libs/db';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { organization } from 'better-auth/plugins';
import { db } from '@/libs/DB';
import { Env } from '@/libs/Env';
import { logger } from '@/libs/Logger';
import { getBaseUrl } from '@/utils/Helpers';

export const auth = betterAuth({
  baseURL: getBaseUrl(),
  secret: Env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema: {
      user: userSchema,
      session: sessionSchema,
      account: accountSchema,
      verification: verificationSchema,
      organization: organizationTable,
      member: organizationMemberTable,
      invitation: organizationInvitationTable,
      team: teamTable,
      teamMember: teamMemberTable,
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
      teams: {
        enabled: true,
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

import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { betterAuth } from 'better-auth';
import { organization } from 'better-auth/plugins';
import { db } from '@/libs/DB';
import { Env } from '@/libs/Env';
import { logger } from '@/libs/Logger';
import {
  accountSchema,
  invitationSchema,
  memberSchema,
  organizationSchema,
  sessionSchema,
  teamMemberSchema,
  teamSchema,
  userSchema,
  verificationSchema,
} from '@/models/Schema';
import { getBaseUrl } from '@/utils/Helpers';

export const auth = betterAuth({
  baseURL: Env.NEXT_PUBLIC_APP_URL,
  secret: Env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema: {
      user: userSchema,
      session: sessionSchema,
      account: accountSchema,
      verification: verificationSchema,
      organization: organizationSchema,
      member: memberSchema,
      invitation: invitationSchema,
      team: teamSchema,
      teamMember: teamMemberSchema,
    },
  }),
  emailAndPassword: {
    enabled: true,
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

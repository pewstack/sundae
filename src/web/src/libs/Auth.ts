import {
  organizationInvitationTable,
  organizationMemberTable,
  organizationRoleTable,
  organizationTable,
} from '@sundae/app-organizations/db';
import { listOrganizationSlugs } from '@sundae/app-organizations/queries';
import { accountTable, sessionTable, userTable, verificationTable } from '@sundae/app-users/db';
import { sundaeConfig } from '@sundae/config';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { organization } from 'better-auth/plugins';
import { headers } from 'next/headers';
import { cache } from 'react';
import * as z from 'zod';
import { isReservedOrganizationSlug } from '@/libs/DashboardPaths';
import { db } from '@/libs/DB';
import { Env } from '@/libs/Env';
import { findAuthInvitation, invitationAdmitsSignUp } from '@/libs/Invitations';
import { logger } from '@/libs/Logger';
import { organizationAccessControl, organizationAccessRoles } from '@/libs/OrganizationAccess';
import { getBaseUrl } from '@/utils/Helpers';

const signUpRequest = z.object({ email: z.string(), invitationId: z.string().optional() });

/**
 * Keeps a closed deployment closed, except to the invitations it sent itself.
 *
 * The pages that lead here are gated too, but the endpoint answers on its own,
 * so the policy has to hold at this end. `disableSignUp` would refuse an
 * invited account along with everything else, which is why this stands in its
 * place.
 */
const guardSignUp = createAuthMiddleware(async (ctx) => {
  if (ctx.path !== '/sign-up/email' || sundaeConfig.settings.allowSignup) {
    return;
  }

  const request = signUpRequest.safeParse(ctx.body);
  const invitation = request.success ? await findAuthInvitation(request.data.invitationId) : null;

  if (!request.success || !invitationAdmitsSignUp({ invitation, email: request.data.email })) {
    throw new APIError('BAD_REQUEST', {
      message: 'Only an invitation can create an account on this deployment',
      code: 'EMAIL_PASSWORD_SIGN_UP_DISABLED',
    });
  }
});

// An existing organization can keep a reserved slug when editing its other settings.
async function guardOrganizationSlug(options: {
  organization: { slug?: string };
  member?: { organizationId: string; userId: string };
}) {
  const { slug } = options.organization;
  if (!slug || !isReservedOrganizationSlug(slug)) {
    return;
  }
  if (options.member) {
    const { userId, organizationId } = options.member;
    const organizations = await listOrganizationSlugs({ db, userId });
    if (organizations.some((item) => item.id === organizationId && item.slug === slug)) {
      return;
    }
  }
  throw new APIError('BAD_REQUEST', {
    code: 'ORGANIZATION_SLUG_RESERVED',
    message: 'This slug is reserved',
  });
}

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
  hooks: {
    before: guardSignUp,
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
      organizationHooks: {
        beforeCreateOrganization: guardOrganizationSlug,
        beforeUpdateOrganization: guardOrganizationSlug,
      },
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

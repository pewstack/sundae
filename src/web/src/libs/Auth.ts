import {
  organizationInvitationTable,
  organizationMemberTable,
  organizationRoleTable,
  organizationTable,
} from '@sundae/app-organizations/db';
import { OrganizationSlugValidation } from '@sundae/app-organizations/validations';
import { accountTable, sessionTable, userTable, verificationTable } from '@sundae/app-users/db';
import { sundaeConfig } from '@sundae/config';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError, createAuthMiddleware, getSessionFromCtx } from 'better-auth/api';
import { organization } from 'better-auth/plugins';
import { headers } from 'next/headers';
import { cache } from 'react';
import * as z from 'zod';
import { isReservedOrganizationSlug } from '@/libs/DashboardPaths';
import { db } from '@/libs/DB';
import { emailConfigured } from '@/libs/Email';
import { Env } from '@/libs/Env';
import { sendInvitationEmail } from '@/libs/InvitationEmail';
import { findAuthInvitation, invitationAdmitsSignUp } from '@/libs/Invitations';
import { organizationAccessControl, organizationAccessRoles } from '@/libs/OrganizationAccess';
import { sendVerificationEmail } from '@/libs/VerificationEmail';
import { getBaseUrl } from '@/utils/Helpers';

const signUpRequest = z.object({ email: z.string(), invitationId: z.string().optional() });

/**
 * Restricts verification to signed-in accounts and guards invitation-only sign-up.
 *
 * The pages that lead here are gated too, but the endpoint answers on its own,
 * so the policy has to hold at this end. `disableSignUp` would refuse an
 * invited account along with everything else, which is why this stands in its
 * place.
 */
const guardAuthRequest = createAuthMiddleware(async (ctx) => {
  // Better Auth checks the address against the session but also allows anonymous requests.
  if (ctx.path === '/send-verification-email' && !(await getSessionFromCtx(ctx))) {
    throw new APIError('UNAUTHORIZED');
  }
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

async function guardOrganizationSlug(options: { organization: { slug?: string } }) {
  const { slug } = options.organization;
  if (slug === undefined) {
    return;
  }
  const parsed = await OrganizationSlugValidation.safeParseAsync(slug);
  if (!parsed.success) {
    throw new APIError('BAD_REQUEST', {
      code: 'INVALID_ORGANIZATION_SLUG',
      message: 'Invalid organization slug',
    });
  }
  if (isReservedOrganizationSlug(slug)) {
    throw new APIError('BAD_REQUEST', {
      code: 'ORGANIZATION_SLUG_RESERVED',
      message: 'This slug is reserved',
    });
  }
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
  emailVerification: {
    sendOnSignUp: false,
    sendOnSignIn: false,
    sendVerificationEmail: emailConfigured ? sendVerificationEmail : undefined,
  },
  hooks: {
    before: guardAuthRequest,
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
      sendInvitationEmail,
    }),
  ],
});

/** Shares the session lookup across the layout, church access checks and page in one request. */
export const getSession = cache(
  async () => await auth.api.getSession({ headers: await headers() }),
);

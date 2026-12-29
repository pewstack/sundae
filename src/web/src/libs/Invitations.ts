import { findPendingInvitation } from '@sundae/app-organizations/queries';
import type { AuthInvitation } from '@sundae/app-users/contracts';
import { hasAccountForEmail } from '@sundae/app-users/queries';
import { db } from '@/libs/DB';

/**
 * Reads the invitation an authentication page was opened for.
 *
 * Sign-in and sign-up run before the visitor has a session, so the identifier
 * in the link is all there is to go on. An invitation that is unknown, already
 * answered or expired reads as none at all.
 * @param invitationId - Identifier the link carries, if it carries one.
 * @returns The open invitation, or `null`.
 */
export const findAuthInvitation = async (invitationId: string | undefined) => {
  if (!invitationId) {
    return null;
  }

  return await findPendingInvitation({ db, invitationId });
};

/**
 * Whether answering an invitation means creating an account first.
 *
 * An invitation names the address it belongs to, and only that address can
 * accept it. Someone invited for the first time has no password to sign in
 * with, so the link has to open sign-up for them and sign-in for the people
 * who already have an account.
 * @param invitation - Open invitation the visitor arrived with.
 * @returns Whether the invited address still has to register.
 */
export const invitationNeedsSignUp = async (invitation: AuthInvitation) =>
  !(await hasAccountForEmail({ db, email: invitation.email }));

/**
 * Whether an invitation asks for the account a sign-up is creating.
 *
 * Only the invited address can accept an invitation, so an account created for
 * any other address answers no invitation at all.
 * @param options - Sign-up to judge.
 * @param options.invitation - The invitation the request carries, if any.
 * @param options.email - Address the account is being created for.
 * @returns Whether the invitation admits this sign-up.
 */
export const invitationAdmitsSignUp = (options: {
  invitation: AuthInvitation | null;
  email: string;
}) =>
  options.invitation !== null &&
  options.invitation.email.trim().toLowerCase() === options.email.trim().toLowerCase();

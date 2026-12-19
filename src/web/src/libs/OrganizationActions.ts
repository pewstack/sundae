'use server';

import { InviteMemberValidation } from '@sundae/app-organizations/validations';
import { APIError } from 'better-auth/api';
import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { organizationUsersSection } from '@/libs/AppMenus';
import { auth } from '@/libs/Auth';

/**
 * Invites someone to the active organization in a role it defines.
 *
 * This runs on the server because the role may be a custom one the tenant
 * created, which only the server knows about. Better Auth decides whether the
 * inviter may hand that role out.
 * @param input Email address to invite and the role to grant.
 * @returns Nothing on success, or the error code the UI reacts to.
 */
export const inviteMemberAction = async (input: { email: string; role: string }) => {
  const { email, role } = InviteMemberValidation.parse(input);

  try {
    await auth.api.createInvitation({ headers: await headers(), body: { email, role } });

    return {};
  } catch (error) {
    if (error instanceof APIError) {
      return { error: { code: error.body?.code } };
    }

    throw error;
  }
};

/**
 * Removes a member from the active organization after Better Auth verifies access.
 * @param memberId Identifier of the membership to remove.
 */
export const removeMemberAction = async (memberId: string) => {
  await auth.api.removeMember({ headers: await headers(), body: { memberIdOrEmail: memberId } });
  revalidatePath(organizationUsersSection.path, 'page');
};

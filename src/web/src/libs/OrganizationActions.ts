'use server';

import { setChurchMembership } from '@sundae/app-churches/queries';
import { InviteMemberValidation, RoleValidation } from '@sundae/app-organizations/validations';
import { APIError } from 'better-auth/api';
import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { getChurchInOrganization } from '@/libs/ActiveChurch';
import { organizationUsersSection } from '@/libs/AppMenus';
import { auth } from '@/libs/Auth';
import { db } from '@/libs/DB';
import { organizationCan } from '@/libs/OrganizationPermissions';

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

    revalidatePath(organizationUsersSection.path, 'page');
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

export async function cancelInvitationAction(invitationId: string) {
  await auth.api.cancelInvitation({ headers: await headers(), body: { invitationId } });
  revalidatePath(organizationUsersSection.path, 'page');
}

export async function changeMemberRoleAction(input: { memberId: string; role: string }) {
  const role = RoleValidation.shape.name.parse(input.role);
  if (role === 'owner' || !(await organizationCan('organizations.members', 'read'))) {
    throw new Error('Role unavailable');
  }
  await auth.api.updateMemberRole({
    headers: await headers(),
    body: { memberId: input.memberId, role },
  });
  revalidatePath('/dashboard', 'layout');
}

export async function assignChurchAction(input: {
  memberId: string;
  churchId: string;
  assigned: boolean;
}) {
  const church = await getChurchInOrganization(input.churchId);
  if (
    !church ||
    typeof input.assigned !== 'boolean' ||
    !(await organizationCan('organizations.members', 'read')) ||
    !(await organizationCan('churches.members', 'read')) ||
    !(await organizationCan('churches.members', 'write'))
  ) {
    throw new Error('Not allowed to change this membership');
  }
  await setChurchMembership({
    db,
    organizationId: church.organizationId,
    churchId: church.id,
    memberId: input.memberId,
    assigned: input.assigned,
  });
  revalidatePath('/dashboard', 'layout');
}

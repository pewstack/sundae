'use server';

import { setChurchMembership } from '@sundae/app-churches/queries';
import type { OrganizationResult } from '@sundae/app-organizations/contracts';
import { findPendingInvitation } from '@sundae/app-organizations/queries';
import {
  InviteMemberValidation,
  OrganizationCreateValidation,
  RoleValidation,
} from '@sundae/app-organizations/validations';
import { APIError } from 'better-auth/api';
import { hasLocale } from 'next-intl';
import { headers } from 'next/headers';
import { getChurchInOrganization } from '@/libs/ActiveChurch';
import { auth, getSession } from '@/libs/Auth';
import { revalidateDashboard } from '@/libs/DashboardContext';
import { isReservedOrganizationSlug } from '@/libs/DashboardPaths';
import { db } from '@/libs/DB';
import { routing } from '@/libs/I18nRouting';
import { invitationDelivery } from '@/libs/InvitationEmail';
import { organizationPermissions } from '@/libs/OrganizationPermissions';
import { slugify } from '@/libs/Slug';
import { rememberWorkspace } from '@/libs/WorkspaceSelection';

/**
 * Creates an organization with an available URL, skipping reserved routes.
 * @param input New organization details.
 * @param input.name Organization display name.
 * @returns The new organization, or the error code the UI reacts to.
 * @throws {Error} When nobody is signed in.
 */
export async function createOrganizationAction(input: {
  name: string;
}): Promise<OrganizationResult & { id?: string }> {
  const session = await getSession();
  if (!session) {
    throw new Error('Not signed in');
  }
  const { name } = OrganizationCreateValidation.parse(input);
  const base = slugify(name);

  async function attempt(suffix: number): Promise<OrganizationResult & { id?: string }> {
    const slug = suffix === 1 ? base : `${base}-${suffix}`;
    try {
      const organization = await auth.api.createOrganization({
        headers: await headers(),
        body: { name, slug },
      });
      return { id: organization?.id };
    } catch (error) {
      if (error instanceof APIError) {
        return error.body?.code === 'ORGANIZATION_ALREADY_EXISTS'
          ? await attempt(suffix + 1)
          : { error: { code: error.body?.code } };
      }
      throw error;
    }
  }

  return await attempt(isReservedOrganizationSlug(base) ? 2 : 1);
}

export async function selectOrganizationAction(organizationId: string) {
  const session = await getSession();
  if (!session) {
    throw new Error('Not signed in');
  }
  return await rememberWorkspace({ userId: session.user.id, organizationId });
}

/**
 * Invites someone to the active organization in a role it defines.
 *
 * This runs on the server because the role may be a custom one the tenant
 * created, which only the server knows about. Better Auth decides whether the
 * inviter may hand that role out.
 * @param target Organization and locale shown in the directory.
 * @param input Email address to invite and the role to grant.
 * @returns The email status for a saved invitation or an invitation error.
 */
export const inviteMemberAction = async (
  target: { organizationId: string; locale: string },
  input: { email: string; role: string },
) => {
  const { email, role } = InviteMemberValidation.parse(input);

  try {
    const locale = hasLocale(routing.locales, target.locale)
      ? target.locale
      : routing.defaultLocale;
    const delivery = await invitationDelivery.run({ locale }, async () => {
      await auth.api.createInvitation({
        headers: await headers(),
        body: { email, role, organizationId: target.organizationId },
      });
      return invitationDelivery.getStore()?.status ?? 'failed';
    });

    revalidateDashboard();
    return { delivery };
  } catch (error) {
    if (error instanceof APIError) {
      return { error: { code: error.body?.code } };
    }

    throw error;
  }
};

/**
 * Removes a member from the active organization after Better Auth verifies access.
 * @param organizationId Organization shown in the directory.
 * @param memberId Identifier of the membership to remove.
 */
export const removeMemberAction = async (organizationId: string, memberId: string) => {
  await auth.api.removeMember({
    headers: await headers(),
    body: { memberIdOrEmail: memberId, organizationId },
  });
  revalidateDashboard();
};

export async function cancelInvitationAction(organizationId: string, invitationId: string) {
  const invitation = await findPendingInvitation({ db, invitationId });
  if (invitation?.organizationId !== organizationId) {
    throw new Error('Invitation unavailable');
  }
  await auth.api.cancelInvitation({ headers: await headers(), body: { invitationId } });
  revalidateDashboard();
}

export async function changeMemberRoleAction(
  organizationId: string,
  input: { memberId: string; role: string },
) {
  const role = RoleValidation.shape.name.parse(input.role);
  if (
    role === 'owner' ||
    !(await organizationPermissions(organizationId).can('organizations.members', 'read'))
  ) {
    throw new Error('Role unavailable');
  }
  await auth.api.updateMemberRole({
    headers: await headers(),
    body: { organizationId, memberId: input.memberId, role },
  });
  revalidateDashboard();
}

export async function assignChurchAction(
  organizationId: string,
  input: {
    memberId: string;
    churchId: string;
    assigned: boolean;
  },
) {
  const { can } = organizationPermissions(organizationId);
  const church = await getChurchInOrganization(organizationId, input.churchId);
  if (
    !church ||
    typeof input.assigned !== 'boolean' ||
    !(await can('organizations.members', 'read')) ||
    !(await can('churches.members', 'read')) ||
    !(await can('churches.members', 'write'))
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
  revalidateDashboard();
}

'use server';

import { setChurchMembership } from '@sundae/app-churches/queries';
import type { OrganizationResult } from '@sundae/app-organizations/contracts';
import { findOrganizationSettings, findPendingInvitation } from '@sundae/app-organizations/queries';
import { organizationLogoKey } from '@sundae/app-organizations/storage';
import {
  InviteMemberValidation,
  OrganizationCreateValidation,
  OrganizationSlugValidation,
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
import { invitationDelivery, invitationLink } from '@/libs/InvitationEmail';
import { discardLogo, storeLogo } from '@/libs/LogoStorage';
import { readOrganizationMetadata } from '@/libs/OrganizationMetadata';
import { organizationPermissions } from '@/libs/OrganizationPermissions';
import { slugify } from '@/libs/Slug';
import { rememberWorkspace } from '@/libs/WorkspaceSelection';

/**
 * Creates an organization with an available URL, skipping reserved routes.
 * @param input - New organization details.
 * @param input.name - Organization display name.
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

/**
 * Saves the organization settings form.
 *
 * This runs on the server because a chosen logo has to reach storage before
 * the row can point at it: the browser sends the picture, never a key, so the
 * object can only land under the organization it belongs to. The object the
 * save replaces is dropped once the row no longer points at it, and a newly
 * written one is dropped again if the save itself fails.
 * @param organizationId - Organization being edited.
 * @param input - The settings as the form holds them.
 * @param input.name - Organization display name.
 * @param input.slug - Organization URL slug.
 * @param input.timeZone - Zone the organization's dates are read in.
 * @param input.weekStart - Day its weeks begin on.
 * @param input.logo - A newly chosen image as a data URL, the key of the one already stored, or `null`.
 * @returns Nothing on success, or the error code the UI reacts to.
 * @throws {Error} When nobody is signed in or the caller may not update this organization.
 */
export async function updateOrganizationAction(
  organizationId: string,
  input: { name: string; slug: string; timeZone: string; weekStart: string; logo: string | null },
): Promise<OrganizationResult> {
  const session = await getSession();
  if (!session) {
    throw new Error('Not signed in');
  }
  if (!(await organizationPermissions(organizationId).can('organization', 'update'))) {
    throw new Error('Not allowed to update this organization');
  }

  const { name } = OrganizationCreateValidation.parse(input);
  const slug = OrganizationSlugValidation.parse(input.slug);
  const stored = await findOrganizationSettings({ db, organizationId });
  if (!stored) {
    return { error: {} };
  }
  if (isReservedOrganizationSlug(slug)) {
    return { error: { code: 'ORGANIZATION_SLUG_RESERVED' } };
  }

  const uploaded = await storeLogo({
    buildKey: (fileName) => organizationLogoKey({ organizationId, name: fileName }),
    value: input.logo,
  });
  if (uploaded.error) {
    return { error: { code: uploaded.error } };
  }
  const logo = uploaded.key;
  const replaced = logo === stored.logo ? null : stored.logo;

  try {
    await auth.api.updateOrganization({
      headers: await headers(),
      body: {
        organizationId,
        data: {
          name,
          slug,
          logo,
          metadata: {
            ...readOrganizationMetadata(stored.metadata),
            timeZone: input.timeZone,
            weekStart: input.weekStart,
          },
        },
      },
    });
  } catch (error) {
    // Nothing points at what was just written, so leave no object behind.
    if (logo !== stored.logo) {
      await discardLogo(logo);
    }
    if (error instanceof APIError) {
      return { error: { code: error.body?.code } };
    }
    throw error;
  }

  await discardLogo(replaced);
  revalidateDashboard();
  return {};
}

export async function selectOrganizationAction(organizationId: string) {
  const session = await getSession();
  if (!session) {
    throw new Error('Not signed in');
  }
  const { landing } = await rememberWorkspace({ userId: session.user.id, organizationId });
  return landing;
}

/**
 * Invites someone to the active organization in a role it defines.
 *
 * This runs on the server because the role may be a custom one the tenant
 * created, which only the server knows about. Better Auth decides whether the
 * inviter may hand that role out.
 * @param target - Organization and locale shown in the directory.
 * @param input - Email address to invite and the role to grant.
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
    const result = await invitationDelivery.run({ locale }, async () => {
      const { id } = await auth.api.createInvitation({
        headers: await headers(),
        body: { email, role, organizationId: target.organizationId },
      });
      const delivery = invitationDelivery.getStore()?.status ?? 'failed';
      return { delivery, link: delivery === 'sent' ? undefined : invitationLink(id, locale) };
    });

    revalidateDashboard();
    return result;
  } catch (error) {
    if (error instanceof APIError) {
      return { error: { code: error.body?.code } };
    }

    throw error;
  }
};

/**
 * Removes a member from the active organization after Better Auth verifies access.
 * @param organizationId - Organization shown in the directory.
 * @param memberId - Identifier of the membership to remove.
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

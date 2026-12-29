import { listOrganizationSlugs } from '@sundae/app-organizations/queries';
import { readWorkspacePreference, saveWorkspacePreference } from '@sundae/app-users/queries';
import { cache } from 'react';
import { getChurches, getChurchInOrganization } from './ActiveChurch';
import { organizationPath, singleOrganizationLanding, workspaceRoot } from './DashboardPaths';
import { db } from './DB';

export const getOrganizations = cache(
  async (userId: string) => await listOrganizationSlugs({ db, userId }),
);

/**
 * Picks the organization a sectionless page still belongs to.
 *
 * Mirrors the precedence `getLandingPath` resolves a destination with: a
 * single organization needs no choice, otherwise the saved preference does.
 * @param userId - Signed-in user.
 * @returns The organization, or null when the choice is ambiguous.
 */
export const getDefaultOrganization = cache(async (userId: string) => {
  const [organizations, preference] = await Promise.all([
    getOrganizations(userId),
    readWorkspacePreference({ db, userId }),
  ]);
  const [only] = organizations;
  if (only && organizations.length === 1) {
    return only;
  }
  return organizations.find((item) => item.id === preference?.organizationId) ?? null;
});

/**
 * Resolves the church a page outside the workspace still belongs to.
 *
 * Settings carry no church in their URL, so the saved selection is what the
 * church list marks as active and what the workspace link returns to.
 * @param userId - Signed-in user.
 * @param organizationId - Organization shown in this tab.
 * @returns The saved church while it remains accessible in this organization.
 */
export const getSavedChurch = cache(async (userId: string, organizationId: string) => {
  const preference = await readWorkspacePreference({ db, userId });
  if (preference?.organizationId === organizationId && preference.churchId) {
    return await getChurchInOrganization(organizationId, preference.churchId);
  }
  // A single accessible church needs no choice, as at the entrance.
  const churches = await getChurches(organizationId);
  const [only] = churches;
  return only && churches.length === 1
    ? await getChurchInOrganization(organizationId, only.id)
    : null;
});

/**
 * Saves an explicit selection. Rendering or prefetching a link never does.
 * @param options - Verified selection to remember.
 * @param options.userId - Signed-in user.
 * @param options.organizationId - Organization the user chose or created in.
 * @param options.church - Church the user chose, when the selection names one.
 * @returns The organization's own root and where this selection lands.
 * @throws {Error} When the user does not belong to the organization.
 */
export async function rememberWorkspace(options: {
  userId: string;
  organizationId: string;
  church?: { id: string; slug: string };
}) {
  const organizations = await getOrganizations(options.userId);
  const organization = organizations.find((item) => item.id === options.organizationId);
  if (!organization) {
    throw new Error('Organization unavailable');
  }
  await saveWorkspacePreference({
    db,
    userId: options.userId,
    organizationId: organization.id,
    churchId: options.church?.id ?? null,
  });
  const root = workspaceRoot(organization.slug);
  // Accepting an invitation can immediately grant access to churches as an admin.
  const landing =
    !options.church && organizations.length === 1
      ? singleOrganizationLanding({
          organizationSlug: organization.slug,
          churches: await getChurches(organization.id),
        })
      : workspaceRoot(organization.slug, options.church?.slug);
  return { root, landing };
}

/**
 * Chooses the landing page without changing the saved selection.
 * @param userId - Signed-in user.
 * @param section - Destination selected from the setup or account menu.
 * @returns A verified destination, or null when no workspace can be selected.
 */
export async function getLandingPath(userId: string, section?: string) {
  const [organizations, preference] = await Promise.all([
    getOrganizations(userId),
    readWorkspacePreference({ db, userId }),
  ]);
  if (!organizations.length && !section) {
    return '/onboarding';
  }
  const [only] = organizations;
  if (only && organizations.length === 1) {
    return singleOrganizationLanding({
      organizationSlug: only.slug,
      churches: await getChurches(only.id),
      savedChurchId: preference?.organizationId === only.id ? preference.churchId : null,
      section,
    });
  }

  const organization = organizations.find((item) => item.id === preference?.organizationId);
  if (!organization) {
    return null;
  }
  if (section) {
    return organizationPath(workspaceRoot(organization.slug), section);
  }
  const church = preference?.churchId
    ? await getChurchInOrganization(organization.id, preference.churchId)
    : null;
  return workspaceRoot(organization.slug, church?.slug);
}

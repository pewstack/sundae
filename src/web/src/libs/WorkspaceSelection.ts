import { listOrganizationSlugs } from '@sundae/app-organizations/queries';
import { readWorkspacePreference, saveWorkspacePreference } from '@sundae/app-users/queries';
import { cache } from 'react';
import { getChurches, getChurchInOrganization } from './ActiveChurch';
import { singleOrganizationLanding, workspacePath, workspaceRoot } from './DashboardPaths';
import { db } from './DB';

export const getOrganizations = cache(
  async (userId: string) => await listOrganizationSlugs({ db, userId }),
);

// Only explicit selections write this preference. Rendering or prefetching a link never does.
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
  // Accepting an invitation can immediately grant access to churches as an admin.
  if (!options.church && organizations.length === 1) {
    return singleOrganizationLanding({
      organizationSlug: organization.slug,
      churches: await getChurches(organization.id),
    });
  }
  return workspaceRoot(organization.slug, options.church?.slug);
}

/**
 * Chooses the landing page without changing the saved selection.
 * @param userId Signed-in user.
 * @param section Destination selected from the setup or account menu.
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
  const church = preference?.churchId
    ? await getChurchInOrganization(organization.id, preference.churchId)
    : null;
  const root = workspaceRoot(organization.slug, church?.slug);
  return section ? workspacePath(root, section) : root;
}

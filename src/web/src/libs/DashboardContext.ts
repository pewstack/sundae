import { listOrganizationSlugs } from '@sundae/app-organizations/queries';
import { readWorkspacePreference, saveWorkspacePreference } from '@sundae/app-users/queries';
import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { getChurches, getChurchInOrganization } from './ActiveChurch';
import { appMenus, churchesSection } from './AppMenus';
import { auth, getSession } from './Auth';
import {
  churchSegment,
  dashboardReturnTo,
  singleOrganizationLanding,
  workspacePath,
  workspaceRoot,
} from './DashboardPaths';
import { db } from './DB';
import { redirect } from './I18nNavigation';

export function revalidateDashboard() {
  revalidatePath('/[locale]/(auth)/(dashboard)', 'layout');
}

export type DashboardParams = {
  locale: string;
  organizationSlug?: string;
  churchSlug?: string;
};

export const getDashboardSession = cache(async (locale: string) => {
  const session = await getSession();
  if (!session) {
    const requestHeaders = await headers();
    const returnTo = dashboardReturnTo(requestHeaders.get('x-dashboard-path'));
    return redirect({ href: { pathname: '/sign-in', query: { returnTo } }, locale });
  }
  return session;
});

export async function getDashboardInvitations(user: { emailVerified: boolean }) {
  if (!user.emailVerified) {
    return [];
  }
  const invitations = await auth.api.listUserInvitations({ headers: await headers() });
  return invitations
    .filter((invitation) => invitation.expiresAt > new Date())
    .map(({ id, organizationName }) => ({ id, organizationName }));
}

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

const resolveWorkspace = cache(
  async (locale: string, organizationSlug?: string, churchSlug?: string) => {
    const { user } = await getDashboardSession(locale);
    if (!organizationSlug) {
      return { root: null, organizationId: null, church: null };
    }
    const organizations = await getOrganizations(user.id);
    const organization = organizations.find((item) => item.slug === organizationSlug);
    if (!organization) {
      return notFound();
    }

    const organizationId = organization.id;
    const root = workspaceRoot(organization.slug);
    if (!churchSlug) {
      return { root, organizationId, church: null };
    }
    const churches = await getChurches(organizationId);
    const target = churches.find((item) => churchSegment(item.slug) === churchSlug);
    const church = target && (await getChurchInOrganization(organizationId, target.id));
    if (!church || churchSegment(church.slug) !== churchSlug) {
      // Let the member link explain missing access without disclosing a church or chart.
      const requestHeaders = await headers();
      const path = requestHeaders.get('x-dashboard-path')?.split('?')[0];
      if (
        appMenus.songs.sections.some((section) => path === `${root}/${churchSlug}${section.path}`)
      ) {
        return { root, organizationId, church: null };
      }
      return redirect({ href: workspacePath(root, churchesSection.path), locale });
    }
    return { root: workspaceRoot(organization.slug, church.slug), organizationId, church };
  },
);

/**
 * Shares the same verified URL context between a page and its layout.
 * @param params Locale and workspace slugs supplied by the route.
 * @param setupSection Menu destination when the user enters from setup or account settings.
 * @returns The verified organization, church and path prefix for this request.
 */
export async function getWorkspace(params: DashboardParams, setupSection?: string) {
  const { locale, organizationSlug, churchSlug } = params;
  if (!organizationSlug && setupSection) {
    const { user } = await getDashboardSession(locale);
    const destination = await getLandingPath(user.id, setupSection);
    if (destination) {
      return redirect({ href: destination, locale });
    }
  }
  return await resolveWorkspace(locale, organizationSlug, churchSlug);
}

export type DashboardContext = Awaited<ReturnType<typeof getWorkspace>>;

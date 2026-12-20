import { listOrganizationSlugs } from '@sundae/app-organizations/queries';
import { readWorkspacePreference, saveWorkspacePreference } from '@sundae/app-users/queries';
import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { getChurches, getChurchGroups, getChurchInOrganization } from './ActiveChurch';
import { churchesSection } from './AppMenus';
import { getSession } from './Auth';
import {
  churchSegment,
  dashboardReturnTo,
  organizationSegment,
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

const getOrganizations = cache(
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
 * Resolves the entrance and unscoped bookmarks without changing the saved selection.
 * @param userId Signed-in user.
 * @param section Section from an unscoped bookmark.
 * @returns A verified destination, or null for organization setup or selection.
 */
export async function getLandingPath(userId: string, section?: string) {
  const [organizations, preference] = await Promise.all([
    getOrganizations(userId),
    readWorkspacePreference({ db, userId }),
  ]);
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

// A bookmark without workspace slugs can still contain filters or a selected tab.
export async function redirectWorkspaceLink(locale: string, destination: string) {
  const requestHeaders = await headers();
  const path = requestHeaders.get('x-dashboard-path') ?? '';
  const query = path.indexOf('?');
  const href = query === -1 ? destination : destination + path.slice(query);
  return redirect({ href, locale });
}

// An old settings bookmark names a specific church, even if the user later switched organizations.
export async function legacyChurchPath(locale: string, churchId: string) {
  const { user } = await getDashboardSession(locale);
  const [organizations, groups] = await Promise.all([getOrganizations(user.id), getChurchGroups()]);
  for (const organization of organizations) {
    const church = groups.get(organization.id)?.churches.find((item) => item.id === churchId);
    if (church) {
      const root = workspaceRoot(organization.slug, church.slug);
      return workspacePath(root, `${churchesSection.path}/${church.id}`);
    }
  }
  return churchesSection.path;
}

const resolveWorkspace = cache(
  async (locale: string, organizationSlug?: string, churchSlug?: string) => {
    const { user } = await getDashboardSession(locale);
    if (!organizationSlug) {
      return { root: null, organizationId: null, church: null };
    }
    const organizations = await getOrganizations(user.id);
    const organization = organizations.find(
      (item) => organizationSegment(item.slug) === organizationSlug,
    );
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
      return redirect({ href: workspacePath(root, churchesSection.path), locale });
    }
    return { root: workspaceRoot(organization.slug, church.slug), organizationId, church };
  },
);

/**
 * Shares the same verified URL context between a page and its layout.
 * @param params Locale and workspace slugs supplied by the route.
 * @param legacyPath Destination to preserve when redirecting an unscoped bookmark.
 * @returns The verified organization, church and path prefix for this request.
 */
export async function getWorkspace(params: DashboardParams, legacyPath?: string) {
  const { locale, organizationSlug, churchSlug } = params;
  if (!organizationSlug && legacyPath) {
    const { user } = await getDashboardSession(locale);
    const destination = await getLandingPath(user.id, legacyPath);
    if (destination) {
      return await redirectWorkspaceLink(locale, destination);
    }
  }
  return await resolveWorkspace(locale, organizationSlug, churchSlug);
}

export type DashboardContext = Awaited<ReturnType<typeof getWorkspace>>;

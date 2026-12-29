import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { getChurches, getChurchInOrganization } from './ActiveChurch';
import { churchesSection } from './AppMenus';
import { churchAppPaths } from './Apps';
import { auth, getSession } from './Auth';
import {
  churchSegment,
  dashboardReturnTo,
  organizationPath,
  workspaceRoot,
} from './DashboardPaths';
import { redirect } from './I18nNavigation';
import {
  getDefaultOrganization,
  getLandingPath,
  getOrganizations,
  getSavedChurch,
} from './WorkspaceSelection';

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

const resolveWorkspace = cache(
  async (locale: string, organizationSlug?: string, churchSlug?: string) => {
    const { user } = await getDashboardSession(locale);
    const empty = {
      organizationRoot: null,
      organizationName: null,
      organizationId: null,
      churchRoot: null,
      church: null,
    };
    if (!organizationSlug) {
      // A sectionless page still belongs to the user's own organization, even
      // though its URL names none.
      const organization = await getDefaultOrganization(user.id);
      if (!organization) {
        return empty;
      }
      const saved = await getSavedChurch(user.id, organization.id);
      return {
        organizationRoot: workspaceRoot(organization.slug),
        organizationName: organization.name,
        organizationId: organization.id,
        churchRoot: saved ? workspaceRoot(organization.slug, saved.slug) : null,
        church: saved,
      };
    }
    const organizations = await getOrganizations(user.id);
    const organization = organizations.find((item) => item.slug === organizationSlug);
    if (!organization) {
      return notFound();
    }

    const organizationId = organization.id;
    const scope = {
      organizationRoot: workspaceRoot(organization.slug),
      organizationName: organization.name,
      organizationId,
    };
    if (!churchSlug) {
      const saved = await getSavedChurch(user.id, organizationId);
      return {
        ...scope,
        churchRoot: saved ? workspaceRoot(organization.slug, saved.slug) : null,
        church: saved,
      };
    }
    const churches = await getChurches(organizationId);
    const target = churches.find((item) => churchSegment(item.slug) === churchSlug);
    const church = target && (await getChurchInOrganization(organizationId, target.id));
    if (!church || churchSegment(church.slug) !== churchSlug) {
      const requestHeaders = await headers();
      const path = requestHeaders.get('x-dashboard-path')?.split('?')[0];
      if (
        churchAppPaths.some((mount) => path === `${scope.organizationRoot}/${churchSlug}${mount}`)
      ) {
        return { ...scope, churchRoot: null, church: null };
      }
      return redirect({
        href: organizationPath(scope.organizationRoot, churchesSection.path),
        locale,
      });
    }
    return {
      ...scope,
      churchRoot: workspaceRoot(organization.slug, church.slug),
      church,
    };
  },
);

/**
 * Shares the same verified URL context between a page and its layout.
 * @param params - Locale and workspace slugs supplied by the route.
 * @param setupSection - Menu destination when the user enters from setup or account settings.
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

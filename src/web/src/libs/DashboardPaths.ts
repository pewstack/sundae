import { sundaeConfig } from '@sundae/config';
import { accountPath, appMenus, churchesSection } from './AppMenus';

const sections = new Set(appMenus.organizations.sections.map(({ path }) => path.slice(1)));
const globalPages = new Set([accountPath.slice(1), 'onboarding']);
const reserved = new Set([
  ...sections,
  ...sundaeConfig.i18n.locales,
  ...globalPages,
  'sign-in',
  'sign-up',
  'accept-invitation',
  'about',
  'portfolio',
  appMenus.counter.path.slice(1),
  'auth',
  'admin',
  'settings',
  'api',
  'monitoring',
  '_next',
  '_vercel',
]);

export function isReservedOrganizationSlug(slug: string) {
  return reserved.has(slug.toLowerCase());
}

// A church can share a slug with an organization section, such as /acme/users.
export function churchSegment(slug: string) {
  return sections.has(slug) ? `~${slug}` : slug;
}

export function workspaceRoot(organizationSlug: string, churchSlug?: string) {
  return churchSlug ? `/${organizationSlug}/${churchSegment(churchSlug)}` : `/${organizationSlug}`;
}

/**
 * Mounts an app destination inside the active church, leaving setup links unscoped.
 * @param root - Verified church path, or null before a church is selected.
 * @param path - Destination from the app manifest.
 * @returns A locale-independent church URL.
 */
export function churchPath(root: string | null, path: string) {
  return root ? `${root}${path}` : path;
}

/**
 * Mounts a settings destination on the organization, outside every church.
 * @param root - Verified organization path, or null before setup.
 * @param path - Destination from the organization menu.
 * @returns A locale-independent settings URL.
 */
export function organizationPath(root: string | null, path: string) {
  if (!root || path === accountPath) {
    return path;
  }
  return path === appMenus.organizations.path ? root : `${root}${path}`;
}

/**
 * Chooses a destination within the user's sole organization without saving a preference.
 * @param options - Accessible workspace and the requested destination.
 * @param options.organizationSlug - Slug of the only organization.
 * @param options.churches - Churches the user can open in that organization.
 * @param options.savedChurchId - Last selected church in this organization.
 * @param options.section - Settings destination selected from the setup or account menu.
 * @returns The scoped path or the church list when the user has a choice to make.
 */
export function singleOrganizationLanding(options: {
  organizationSlug: string;
  churches: readonly { id: string; slug: string }[];
  savedChurchId?: string | null;
  section?: string;
}) {
  const { churches, organizationSlug, savedChurchId, section } = options;
  const organization = workspaceRoot(organizationSlug);
  // Settings never carry a church, so the section decides the destination on its own.
  if (section) {
    return organizationPath(organization, section);
  }
  const church =
    churches.length === 1 ? churches[0] : churches.find((item) => item.id === savedChurchId);
  if (church) {
    return workspaceRoot(organizationSlug, church.slug);
  }
  return churches.length > 1 ? organizationPath(organization, churchesSection.path) : organization;
}

// Only the first segment can collide with public routes and locale prefixes.
export function isDashboardPath(path: string) {
  const [, first] = path.split('/');
  return (
    !first || globalPages.has(first) || sections.has(first) || !isReservedOrganizationSlug(first)
  );
}

/**
 * Accepts only local workspace destinations supplied by the sign-in flow.
 * @param path - Untrusted return path.
 * @returns A workspace link, defaulting to the signed-in entrance.
 */
export function dashboardReturnTo(path: unknown) {
  if (
    typeof path !== 'string' ||
    !/^\/(?:[a-zA-Z0-9_~-]+\/)*[a-zA-Z0-9_~-]*(?:\?[^#]*)?$/u.test(path)
  ) {
    return '/';
  }
  const [pathname = '/'] = path.split('?');
  return isDashboardPath(pathname) ? path : '/';
}

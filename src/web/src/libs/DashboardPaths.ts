import { sundaeConfig } from '@sundae/config';
import { accountPath, appMenus, churchesSection } from './AppMenus';

const sections = new Set(appMenus.organizations.sections.map(({ path }) => path.slice(1)));
const account = accountPath.slice(1);
const reserved = new Set([
  ...sections,
  ...sundaeConfig.i18n.locales,
  account,
  'user-profile',
  'dashboard',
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

// Older organizations created through the auth API can have non-URL-safe slugs.
function slugSegment(slug: string, collision: boolean) {
  if (!/^[a-zA-Z0-9_-]+$/u.test(slug)) {
    const bytes = new TextEncoder().encode(slug);
    return `~~${Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
  }
  return collision ? `~${slug}` : slug;
}

export function organizationSegment(slug: string) {
  return slugSegment(slug, isReservedOrganizationSlug(slug));
}

export function churchSegment(slug: string) {
  return slugSegment(slug, sections.has(slug) || slug === 'user-profile');
}

export function workspaceRoot(organizationSlug: string, churchSlug?: string) {
  const organization = `/${organizationSegment(organizationSlug)}`;
  return churchSlug ? `${organization}/${churchSegment(churchSlug)}` : organization;
}

/**
 * Mounts a manifest destination under the current workspace, leaving setup links unscoped.
 * @param root Verified workspace path, or null before setup.
 * @param path Destination from the app manifest.
 * @returns A locale-independent workspace URL.
 */
export function workspacePath(root: string | null, path: string) {
  if (!root || path === accountPath) {
    return path;
  }
  return path === appMenus.organizations.path ? root : `${root}${path}`;
}

/**
 * Chooses a destination within the user's sole organization without saving a preference.
 * @param options Accessible workspace and the requested destination.
 * @param options.organizationSlug Slug of the only organization.
 * @param options.churches Churches the user can open in that organization.
 * @param options.savedChurchId Last selected church in this organization.
 * @param options.section Section from an unscoped bookmark.
 * @returns The scoped path or the church list when the user has a choice to make.
 */
export function singleOrganizationLanding(options: {
  organizationSlug: string;
  churches: readonly { id: string; slug: string }[];
  savedChurchId?: string | null;
  section?: string;
}) {
  const { churches, organizationSlug, savedChurchId, section } = options;
  const church =
    churches.length === 1 ? churches[0] : churches.find((item) => item.id === savedChurchId);
  const root = workspaceRoot(organizationSlug, church?.slug);
  if (section) {
    return workspacePath(root, section);
  }
  return !church && churches.length > 1 ? workspacePath(root, churchesSection.path) : root;
}

// Only the first segment can collide with public routes and locale prefixes.
export function isDashboardPath(path: string) {
  const [, first] = path.split('/');
  return !first || first === account || sections.has(first) || !isReservedOrganizationSlug(first);
}

// Legacy links can contain a slug that used to be available below /dashboard.
export function legacyDashboardPath(path: string) {
  if (path === '/dashboard' || path === '/dashboard/') {
    return '/';
  }
  if (!path.startsWith('/dashboard/')) {
    return null;
  }
  const [first, ...rest] = path.slice('/dashboard/'.length).split('/');
  if (!first || !/^[a-zA-Z0-9_~-]+$/u.test(first)) {
    return '/';
  }
  if (first === 'user-profile' || rest.at(-1) === 'user-profile') {
    return accountPath;
  }
  const segment = !sections.has(first) && isReservedOrganizationSlug(first) ? `~${first}` : first;
  return `/${[segment, ...rest].join('/')}`;
}

/**
 * Accepts only local workspace destinations supplied by the sign-in flow.
 * @param path Untrusted return path.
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
  const destination = legacyDashboardPath(pathname) ?? pathname;
  return isDashboardPath(destination) ? destination + path.slice(pathname.length) : '/';
}

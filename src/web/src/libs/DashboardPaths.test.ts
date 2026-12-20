import { describe, expect, it } from 'vitest';
import {
  dashboardReturnTo,
  isDashboardPath,
  isReservedOrganizationSlug,
  singleOrganizationLanding,
  workspacePath,
  workspaceRoot,
} from './DashboardPaths';

describe(workspacePath, () => {
  it('mounts each workspace at its slugs and keeps the account global', () => {
    const organization = workspaceRoot('hillsong');
    const church = workspaceRoot('hillsong', 'stockholm');
    expect(workspacePath(organization, '/organization')).toBe('/hillsong');
    expect(workspacePath(organization, '/users')).toBe('/hillsong/users');
    expect(workspacePath(church, '/services/plans')).toBe('/hillsong/stockholm/services/plans');
    expect(workspacePath(church, '/account')).toBe('/account');
    expect(workspacePath(null, '/organization')).toBe('/organization');
  });

  it('distinguishes church slugs from organization sections', () => {
    expect(workspaceRoot('acme', 'apps')).toBe('/acme/apps');
    expect(workspaceRoot('acme', 'fr')).toBe('/acme/fr');
    expect(workspaceRoot('acme', 'churches')).toBe('/acme/~churches');
  });
});

describe(singleOrganizationLanding, () => {
  const north = { id: '1', slug: 'north' };
  const south = { id: '2', slug: 'south' };
  const organizationSlug = 'acme';

  it('opens the organization when no churches are accessible', () => {
    expect(
      singleOrganizationLanding({ organizationSlug, churches: [], savedChurchId: north.id }),
    ).toBe('/acme');
  });

  it('keeps the selected menu section when opening the only church', () => {
    const options = { organizationSlug, churches: [north] };
    expect(singleOrganizationLanding(options)).toBe('/acme/north');
    expect(singleOrganizationLanding({ ...options, savedChurchId: south.id })).toBe('/acme/north');
    expect(singleOrganizationLanding({ ...options, section: '/users' })).toBe('/acme/north/users');
  });

  it('prefers a saved church and offers a choice when that church is unavailable', () => {
    const options = { organizationSlug, churches: [north, south] };
    expect(singleOrganizationLanding({ ...options, savedChurchId: south.id })).toBe('/acme/south');
    expect(singleOrganizationLanding(options)).toBe('/acme/churches');
    expect(singleOrganizationLanding({ ...options, savedChurchId: 'removed' })).toBe(
      '/acme/churches',
    );
    expect(singleOrganizationLanding({ ...options, section: '/users' })).toBe('/acme/users');
  });
});

describe(isReservedOrganizationSlug, () => {
  it('reserves public pages, system paths, setup and configured locale names', () => {
    for (const name of [
      'api',
      'auth',
      'admin',
      'settings',
      'account',
      'onboarding',
      'organization',
      'sign-up',
      'sign-in',
      'accept-invitation',
      'counter',
      'portfolio',
      'about',
      'en',
      'fr',
      'sv',
      'ru',
    ]) {
      expect(isReservedOrganizationSlug(name)).toBeTruthy();
    }
    for (const name of ['go', 'apiary', 'accounts', 'about-us']) {
      expect(isReservedOrganizationSlug(name)).toBeFalsy();
      expect(isDashboardPath(workspaceRoot(name))).toBeTruthy();
    }
  });
});

describe(dashboardReturnTo, () => {
  it('keeps the original workspace link and its filters', () => {
    const link = '/acme/north/users?name=Alex%20Martin';
    expect(dashboardReturnTo(link)).toBe(link);
    expect(dashboardReturnTo('/account')).toBe('/account');
    expect(dashboardReturnTo('/onboarding')).toBe('/onboarding');
  });

  it('rejects external links, public routes, system paths and traversal', () => {
    for (const path of [
      '//example.com',
      '/acme/../sign-out',
      '/%2e%2e',
      '/api/auth',
      '/sign-in',
      '/fr/sign-up',
      '/counter',
      ['/acme'],
    ]) {
      expect(dashboardReturnTo(path)).toBe('/');
    }
  });
});

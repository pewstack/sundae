import { organizationsApp } from '@sundae/app-organizations/definition';
import { describe, expect, it } from 'vitest';
import { appCatalog, navigationFor } from './Apps';

describe('Organization menu', () => {
  const options = { appId: organizationsApp.id, canAccessApp: appCatalog.offers };

  it('keeps General and Churches available without a member read grant', () => {
    const menu = navigationFor(options);
    expect(menu?.sections.map((section) => section.id)).toStrictEqual([
      'general',
      'apps',
      'churches',
    ]);
    expect(menu?.path).toBe('/dashboard/organization');
  });

  it('resolves Users through the organization membership permission', () => {
    const menu = navigationFor({
      ...options,
      hasPermission: (owner, key) =>
        owner === organizationsApp.id && key === 'organizations.members',
    });
    expect(menu?.sections.map((section) => section.id)).toStrictEqual([
      'general',
      'apps',
      'users',
      'churches',
    ]);
    expect(menu?.sections.find((section) => section.id === 'users')).toMatchObject({
      appId: organizationsApp.id,
      labelTransKey: 'Organization.users',
      path: '/dashboard/users',
      permission: 'organizations.members',
    });
  });
});

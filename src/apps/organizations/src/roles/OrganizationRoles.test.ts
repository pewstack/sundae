import { describe, expect, it } from 'vitest';
import { administersOrganization, isReservedRoleName } from './OrganizationRoles';

describe(isReservedRoleName, () => {
  it('reserves the owner role', () => {
    expect(isReservedRoleName('owner')).toBeTruthy();
  });

  it('reserves the admin role', () => {
    expect(isReservedRoleName('admin')).toBeTruthy();
  });

  it('leaves the member role configurable', () => {
    expect(isReservedRoleName('member')).toBeFalsy();
  });

  it('leaves a custom name free', () => {
    expect(isReservedRoleName('director')).toBeFalsy();
  });
});

describe(administersOrganization, () => {
  it('reports the owner as an administrator', () => {
    expect(administersOrganization('owner')).toBeTruthy();
  });

  it('reports an admin as an administrator', () => {
    expect(administersOrganization('admin')).toBeTruthy();
  });

  it('reports a custom role as not an administrator', () => {
    expect(administersOrganization('director')).toBeFalsy();
  });
});

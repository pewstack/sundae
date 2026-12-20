import type { AppDefinition } from '@sundae/libs/registry';
import { describe, expect, it } from 'vitest';
import {
  inheritsChurchAdmin,
  managesChurch,
  permissionsForChurchRole,
  resolveChurchRole,
} from './ChurchRoles';

const songs = {
  id: 'songs',
  nameTransKey: 'Songs.name',
  descriptionTransKey: 'Songs.description',
  permissions: [
    {
      key: 'songs.library',
      actions: ['read', 'write'],
      titleTransKey: 'Songs.permissions.library',
      descrTransKey: 'Songs.permissions.library_description',
    },
  ],
} as const satisfies AppDefinition;

describe(resolveChurchRole, () => {
  it('denies a user outside the organization', () => {
    expect(resolveChurchRole({ organizationRole: null, churchRole: 'admin' })).toBeNull();
  });

  it('administers every church for the organization owner', () => {
    expect(resolveChurchRole({ organizationRole: 'owner', churchRole: null })).toBe('admin');
  });

  it('administers every church for an organization admin', () => {
    expect(resolveChurchRole({ organizationRole: 'admin', churchRole: null })).toBe('admin');
  });

  it('keeps the explicit role of an organization member', () => {
    expect(resolveChurchRole({ organizationRole: 'member', churchRole: 'director' })).toBe(
      'director',
    );
  });

  it('denies an organization member with no membership of the church', () => {
    expect(resolveChurchRole({ organizationRole: 'member', churchRole: null })).toBeNull();
  });

  it('denies a custom organization role with no membership of the church', () => {
    expect(resolveChurchRole({ organizationRole: 'director', churchRole: null })).toBeNull();
  });

  it('raises an organization owner above a narrower church membership', () => {
    expect(resolveChurchRole({ organizationRole: 'owner', churchRole: 'member' })).toBe('admin');
  });
});

describe(inheritsChurchAdmin, () => {
  it('reports the organization owner as inheriting church admin', () => {
    expect(inheritsChurchAdmin('owner')).toBeTruthy();
  });

  it('reports an organization admin as inheriting church admin', () => {
    expect(inheritsChurchAdmin('admin')).toBeTruthy();
  });

  it('reports a plain organization member as not inheriting church admin', () => {
    expect(inheritsChurchAdmin('member')).toBeFalsy();
  });

  it('reports a custom organization role as not inheriting church admin', () => {
    expect(inheritsChurchAdmin('director')).toBeFalsy();
  });
});

describe(permissionsForChurchRole, () => {
  it('grants a church admin everything the church runs', () => {
    expect(permissionsForChurchRole({ role: 'admin', apps: [songs] })).toStrictEqual({
      'songs.library': ['read', 'write'],
    });
  });

  it('grants a church admin nothing from an app the church does not run', () => {
    expect(permissionsForChurchRole({ role: 'admin', apps: [] })).toStrictEqual({});
  });

  it('grants a configured role what it stores', () => {
    const permissions = permissionsForChurchRole({
      role: 'member',
      grant: { 'songs.library': ['read'] },
      apps: [songs],
    });

    expect(permissions).toStrictEqual({ 'songs.library': ['read'] });
  });

  it('drops a grant for an app the church switched off', () => {
    const permissions = permissionsForChurchRole({
      role: 'director',
      grant: { 'songs.library': ['read'] },
      apps: [],
    });

    expect(permissions).toStrictEqual({});
  });

  it('grants nothing to a role with no stored permissions', () => {
    expect(permissionsForChurchRole({ role: 'member', apps: [songs] })).toStrictEqual({});
  });
});

describe(managesChurch, () => {
  it('reports an admin as managing the church', () => {
    expect(managesChurch('admin')).toBeTruthy();
  });

  it('reports a member as not managing the church', () => {
    expect(managesChurch('member')).toBeFalsy();
  });

  it('reports a custom role as not managing the church', () => {
    expect(managesChurch('director')).toBeFalsy();
  });
});

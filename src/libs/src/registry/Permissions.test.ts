import { describe, expect, it } from 'vitest';
import type { AppDefinition } from './AppDefinition';
import { allows, fullPermissionSet, limitToApps, permissionStatements } from './Permissions';

const people = {
  id: 'people',
  nameTransKey: 'People.name',
  descriptionTransKey: 'People.description',
  permissions: [
    {
      key: 'people.contacts',
      actions: ['read', 'write'],
      titleTransKey: 'People.permissions.contacts',
      descrTransKey: 'People.permissions.contacts_description',
    },
  ],
} as const satisfies AppDefinition;

const songs = {
  id: 'songs',
  nameTransKey: 'Songs.name',
  descriptionTransKey: 'Songs.description',
  permissions: [
    {
      key: 'songs.library',
      actions: ['read'],
      titleTransKey: 'Songs.permissions.library',
      descrTransKey: 'Songs.permissions.library_description',
    },
  ],
} as const satisfies AppDefinition;

describe(allows, () => {
  it('allows an action the grant names', () => {
    expect(allows({ 'people.contacts': ['read'] }, { 'people.contacts': ['read'] })).toBeTruthy();
  });

  it('allows an action a wider grant covers', () => {
    expect(
      allows({ 'people.contacts': ['read', 'write'] }, { 'people.contacts': ['write'] }),
    ).toBeTruthy();
  });

  it('denies writing to a resource granted for reading', () => {
    expect(allows({ 'people.contacts': ['read'] }, { 'people.contacts': ['write'] })).toBeFalsy();
  });

  it('denies a resource the grant leaves out', () => {
    expect(allows({ 'people.contacts': ['write'] }, { 'songs.library': ['read'] })).toBeFalsy();
  });

  it('denies when one of several resources is missing', () => {
    expect(
      allows(
        { 'people.contacts': ['read'] },
        { 'people.contacts': ['read'], 'songs.library': ['read'] },
      ),
    ).toBeFalsy();
  });

  it('allows an empty requirement', () => {
    expect(allows({}, {})).toBeTruthy();
  });
});

describe(permissionStatements, () => {
  it('collects the resources of every app', () => {
    expect(permissionStatements([people, songs])).toStrictEqual({
      'people.contacts': ['read', 'write'],
      'songs.library': ['read'],
    });
  });

  it('returns nothing for apps declaring no resource', () => {
    expect(permissionStatements([{ ...people, permissions: undefined }])).toStrictEqual({});
  });
});

describe(fullPermissionSet, () => {
  it('grants every action of every resource', () => {
    expect(
      allows(fullPermissionSet([people, songs]), { 'people.contacts': ['write'] }),
    ).toBeTruthy();
  });
});

describe(limitToApps, () => {
  it('drops a resource no running app declares', () => {
    const limited = limitToApps({ 'people.contacts': ['read'], 'songs.library': ['read'] }, [
      songs,
    ]);

    expect(limited).toStrictEqual({ 'songs.library': ['read'] });
  });

  it('drops an action the running app no longer offers', () => {
    const limited = limitToApps({ 'songs.library': ['read', 'write'] }, [songs]);

    expect(limited).toStrictEqual({ 'songs.library': ['read'] });
  });
});

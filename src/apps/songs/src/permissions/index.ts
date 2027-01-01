import type { AppPermission, PermissionSet } from '@sundae/libs/registry';
import { allows } from '@sundae/libs/registry';
import type { Collection, SongsChange, SongsGrants } from '../contracts';

export const songsPermissions = [
  {
    key: 'songs.library',
    actions: ['read', 'write'],
    titleTransKey: 'Songs.permissions.library',
    descrTransKey: 'Songs.permissions.library_description',
  },
  {
    key: 'songs.collections',
    actions: ['read', 'write'],
    titleTransKey: 'Songs.permissions.collections',
    descrTransKey: 'Songs.permissions.collections_description',
  },
] as const satisfies readonly AppPermission<string>[];

/**
 * Requires library access for every chart, including those in rehearsals.
 * @param permissions - Current role grants for enabled apps in this church.
 * @returns The reader's capabilities, or null without library access.
 */
export function songsGrants(permissions: PermissionSet): SongsGrants | null {
  if (!allows(permissions, { 'songs.library': ['read'] })) {
    return null;
  }
  const canEditLibrary = allows(permissions, { 'songs.library': ['write'] });
  if (!allows(permissions, { 'songs.collections': ['read'] })) {
    return { canEditLibrary, sharedCollections: 'none' };
  }
  return {
    canEditLibrary,
    sharedCollections: allows(permissions, { 'songs.collections': ['write'] }) ? 'write' : 'read',
  };
}

/**
 * Screens the requested change before the store checks the current row in SQL.
 * @param grants - Verified permissions for this request.
 * @param change - Change requested by the musician.
 * @returns Whether the reader can request this kind of change.
 */
export function canChangeSongs(grants: SongsGrants, change: SongsChange) {
  switch (change?.type) {
    case 'publish':
    case 'archive': {
      return grants.canEditLibrary;
    }
    case 'preferences': {
      return true;
    }
    case 'collection': {
      return !change.collection?.isPublic || grants.sharedCollections === 'write';
    }
    case 'appendEntry': {
      return !change.isPublic || grants.sharedCollections === 'write';
    }
    case 'claimCollection': {
      return grants.sharedCollections === 'write';
    }
    default: {
      return false;
    }
  }
}

export function canEditCollection(grants: SongsGrants, collection: Collection) {
  return collection.isPublic
    ? grants.sharedCollections === 'write' && (collection.isOwner || !collection.isLocked)
    : collection.isOwner;
}

import type { AppPermission, PermissionSet } from '@sundae/libs/registry';
import { allows } from '@sundae/libs/registry';

export const songsPermissions = [
  {
    key: 'songs.library',
    actions: ['read', 'write'],
    titleTransKey: 'Songs.permissions.library',
    descrTransKey: 'Songs.permissions.library_description',
  },
] as const satisfies readonly AppPermission<string>[];

/**
 * Resolves library access for readers and editors.
 * @param permissions - Effective permissions in the church's enabled apps.
 * @returns Editing rights, or null without library access.
 */
export function songsLibraryAccess(permissions: PermissionSet) {
  const resource = songsPermissions[0].key;
  return allows(permissions, { [resource]: ['read'] })
    ? { canEdit: allows(permissions, { [resource]: ['write'] }) }
    : null;
}

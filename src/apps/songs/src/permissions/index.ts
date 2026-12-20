import type { AppPermission } from '@sundae/libs/registry';

export const songsPermissions = [
  {
    key: 'songs.library',
    actions: ['read', 'write'],
    titleTransKey: 'Songs.permissions.library',
    descrTransKey: 'Songs.permissions.library_description',
  },
] as const satisfies readonly AppPermission<string>[];

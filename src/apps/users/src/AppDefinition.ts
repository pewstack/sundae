import type { AppDefinition } from '@sundae/libs/registry';

/**
 * Declares Users as a platform app. Every deployment runs it, since an account
 * is what everything else hangs off.
 */
export const usersApp = {
  id: 'users',
  required: true,
  nameTransKey: 'Users.name',
  descriptionTransKey: 'Users.description',
  appearance: { icon: 'user', palette: 'slate' },
} as const satisfies AppDefinition;

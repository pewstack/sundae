import type { AppDefinition } from '@sundae/libs/registry';

/**
 * Declares Users as a platform app. Every deployment runs it, since an account
 * is what everything else hangs off.
 *
 * The translation keys resolve once this package owns the `UserProfile`
 * namespace; the web shell still holds it.
 */
export const usersApp = {
  id: 'users',
  required: true,
  nameTransKey: 'UserProfile.name',
  descriptionTransKey: 'UserProfile.description',
  appearance: { icon: 'user', accent: 'slate' },
} as const satisfies AppDefinition;

import type { AppDefinition } from '@sundae/libs/registry';
import { organizationPermissions } from './permissions';

/**
 * Declares Organizations as a platform app. Every deployment runs it, since an
 * organization is the tenant every church belongs to.
 *
 * The translation keys resolve once this package owns the `Organization`
 * namespace; the web shell still holds it.
 */
export const organizationsApp = {
  id: 'organizations',
  required: true,
  depends_on: ['users'],
  nameTransKey: 'Organization.name',
  descriptionTransKey: 'Organization.description',
  appearance: { icon: 'building', accent: 'slate' },
  permissions: organizationPermissions,
} as const satisfies AppDefinition;

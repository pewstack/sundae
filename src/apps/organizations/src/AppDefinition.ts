import type { AppDefinition } from '@sundae/libs/registry';
import { organizationPermissions } from './permissions';

/**
 * Declares Organizations as a platform app. Every deployment runs it, since an
 * organization is the tenant every church belongs to.
 */
export const organizationsApp = {
  id: 'organizations',
  required: true,
  depends_on: ['users'],
  nameTransKey: 'Organization.name',
  descriptionTransKey: 'Organization.description',
  appearance: { icon: 'building', palette: 'blue' },
  permissions: organizationPermissions,
} as const satisfies AppDefinition;

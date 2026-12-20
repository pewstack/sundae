import type { AppDefinition } from '@sundae/libs/registry';
import { churchPermissions } from './permissions';

/**
 * Declares Churches as a platform app. Every deployment runs it, since a
 * church is what every other app's data hangs off.
 *
 * The translation keys resolve once this package owns the `Churches`
 * namespace; the web shell still holds it.
 */
export const churchesApp = {
  id: 'churches',
  required: true,
  depends_on: ['organizations'],
  nameTransKey: 'Churches.name',
  descriptionTransKey: 'Churches.description',
  appearance: { icon: 'church', palette: 'amber' },
  permissions: churchPermissions,
} as const satisfies AppDefinition;

import type { AppDefinition } from '@sundae/libs/registry';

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
  appearance: { icon: 'church', accent: 'amber' },
} as const satisfies AppDefinition;

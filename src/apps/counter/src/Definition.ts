import type { AppDefinition } from '@sundae/core/apps';

/** Declares Counter as a standalone app with a single page. */
export const counterApp = {
  id: 'counter',
  nameKey: 'Counter.name',
  descriptionKey: 'Counter.description',
  appearance: { icon: 'hash', accent: 'blue' },
  home: { path: '/counter' },
  extensionPoints: ['counter.navigation'],
} as const satisfies AppDefinition;

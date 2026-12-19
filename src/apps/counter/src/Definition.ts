import type { AppDefinition } from '@sundae/libs/registry';

/** Declares Counter as a standalone app. Clients decide where to mount it. */
export const counterApp = {
  id: 'counter',
  nameTransKey: 'Counter.name',
  descriptionTransKey: 'Counter.description',
  appearance: { icon: 'hash', accent: 'blue' },
} as const satisfies AppDefinition;

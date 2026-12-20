import type { AppDefinition } from '@sundae/libs/registry';
import { counterPermissions } from './permissions';

/** Declares Counter as a standalone app. Clients decide where to mount it. */
export const counterApp = {
  id: 'counter',
  nameTransKey: 'Counter.name',
  descriptionTransKey: 'Counter.description',
  appearance: { icon: 'hash', palette: 'pine' },
  permissions: counterPermissions,
} as const satisfies AppDefinition;

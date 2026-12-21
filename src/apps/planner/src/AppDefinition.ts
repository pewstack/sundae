import type { AppDefinition } from '@sundae/libs/registry';
import { plannerPermissions } from './permissions';

export const plannerApp = {
  id: 'planner',
  nameTransKey: 'Planner.name',
  descriptionTransKey: 'Planner.description',
  appearance: { icon: 'calendar', accent: 'pine' },
  enabledByDefault: false,
  permissions: plannerPermissions,
} as const satisfies AppDefinition;

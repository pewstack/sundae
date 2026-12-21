import type { AppDefinition } from '@sundae/libs/registry';
import { songsPermissions } from './permissions';

export const songsApp = {
  id: 'songs',
  nameTransKey: 'Songs.name',
  descriptionTransKey: 'Songs.description',
  appearance: { icon: 'music', accent: 'rose' },
  enabledByDefault: false,
  permissions: songsPermissions,
} as const satisfies AppDefinition;

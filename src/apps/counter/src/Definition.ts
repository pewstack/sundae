import type { AppDefinition } from '@sundae/core/apps';

/** The counter app, mounted by the host that installs this package */
export const counterApp: AppDefinition = {
  id: 'counter',
  path: '/counter',
};

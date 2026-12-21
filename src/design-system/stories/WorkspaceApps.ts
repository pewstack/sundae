import { useState } from 'react';
import { workspacePalettes } from './AppPalettes';

// Churches and membership belong to Organization. The Users app supplies Account.
export const organizationSections = ['general', 'app_churches', 'app_users'] as const;

const apps = workspacePalettes
  .filter((app) => app.id !== 'churches')
  .map((app) => {
    if (app.id === 'organizations') {
      return { ...app, name: 'organization' } as const;
    }
    if (app.id === 'users') {
      return { ...app, name: 'account' } as const;
    }
    return app;
  });

type AppId = (typeof apps)[number]['id'];

export function useAppMenu(options: { counterEnabled?: boolean }) {
  const [activeId, setActiveId] = useState<AppId>('organizations');
  const enabled = apps.filter((app) => app.id !== 'counter' || options.counterEnabled !== false);
  return {
    apps: enabled,
    active: enabled.find((app) => app.id === activeId),
    onAppChange: setActiveId,
  };
}

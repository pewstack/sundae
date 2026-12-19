'use client';

import type { ChurchActions } from '@sundae/app-churches/contracts';
import { ChurchDashboard } from '@sundae/app-churches/ui/web';
import { useChurchSwitch } from './ChurchSwitch';

// The church list shares the header’s switch confirmation and navigation.
export function ChurchDashboardHost(
  props: Omit<React.ComponentProps<typeof ChurchDashboard>, 'actions'> & {
    actions: Omit<ChurchActions, 'setActiveChurch'>;
  },
) {
  const setActiveChurch = useChurchSwitch();
  return <ChurchDashboard {...props} actions={{ ...props.actions, setActiveChurch }} />;
}

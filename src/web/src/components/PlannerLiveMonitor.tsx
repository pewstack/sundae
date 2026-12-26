'use client';

import type { LiveAudience, LiveTime } from '@sundae/app-planner/contracts';
import { LiveMonitor } from '@sundae/app-planner/ui/web';
import type { PlannerLiveAccess } from '@/libs/PlannerLive';
import { plannerLiveActions } from '@/libs/PlannerLive';

export function PlannerLiveMonitor(props: {
  live: PlannerLiveAccess;
  time: LiveTime;
  display: LiveAudience;
}) {
  return (
    <LiveMonitor
      actions={plannerLiveActions(props.live)}
      time={props.time}
      display={props.display}
    />
  );
}

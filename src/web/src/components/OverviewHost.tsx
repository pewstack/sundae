'use client';

import type { Overview, OverviewActions } from '@sundae/app-planner/contracts';
import { OverviewWorkspace } from '@sundae/app-planner/ui/web';
import { usePathname, useRouter } from 'next/navigation';
import { plannerPath } from '@/libs/PlannerNavigation';
import { usePlannerRefresh } from './usePlannerRefresh';

export function OverviewHost(props: {
  churchName: string;
  workspaceKey: string;
  overview: Overview;
  actions?: OverviewActions;
}) {
  const router = useRouter();
  const pathname = usePathname();
  usePlannerRefresh();
  return (
    <OverviewWorkspace
      key={props.workspaceKey}
      {...props}
      onPeriod={(period, compare) => {
        const params = new URLSearchParams({ from: period.from, to: period.to });
        if (period.serviceTypeId) {
          params.set('type', period.serviceTypeId);
        }
        if (compare) {
          params.set('compare', '1');
        }
        router.push(`${pathname}?${params.toString()}`);
      }}
      planLink={(plan, past) =>
        plannerPath(pathname.replace(/\/overview$/u, ''), {
          tab: past ? 'past' : 'upcoming',
          page: 0,
          plan,
          published: !props.actions,
        })
      }
    />
  );
}

'use client';

import type { Overview, OverviewActions, OverviewView } from '@sundae/app-planner/contracts';
import { OverviewWorkspace } from '@sundae/app-planner/ui/web';
import { usePathname, useRouter } from 'next/navigation';
import { overviewLinks } from '@/libs/PlannerNavigation';
import { usePlannerRefresh } from './usePlannerRefresh';

export function OverviewHost(props: {
  churchName: string;
  workspaceKey: string;
  overview: Overview;
  actions?: OverviewActions;
  view?: OverviewView;
}) {
  const router = useRouter();
  const root = usePathname().replace(/\/overview$/u, '');
  usePlannerRefresh();
  const { planLink, periodPath, columnPath } = overviewLinks(root, props);
  return (
    <OverviewWorkspace
      key={props.workspaceKey}
      {...props}
      onPeriod={(period, compare, filters?: Pick<OverviewView, 'series' | 'season'>) => {
        router.push(periodPath(period, compare, filters), { scroll: false });
      }}
      onColumn={(id) => {
        router.replace(columnPath(id), { scroll: false });
      }}
      planLink={planLink}
    />
  );
}

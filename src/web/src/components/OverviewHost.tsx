'use client';

import type { Overview, OverviewActions, OverviewView } from '@sundae/app-planner/contracts';
import { OverviewWorkspace } from '@sundae/app-planner/ui/web';
import { usePathname, useRouter } from 'next/navigation';
import type { FilterNavigation } from '@/libs/PlannerNavigation';
import { overviewLinks, overviewPath } from '@/libs/PlannerNavigation';
import { usePlannerNavigation } from './usePlannerNavigation';
import { usePlannerRefresh } from './usePlannerRefresh';

export function OverviewHost(
  props: FilterNavigation & {
    churchName: string;
    workspaceKey: string;
    overview: Overview;
    actions?: OverviewActions;
    view?: OverviewView;
  },
) {
  const router = useRouter();
  const root = usePathname().replace(/\/overview$/u, '');
  usePlannerRefresh();
  const navigate = usePlannerNavigation(props, props.view);
  const { planLink, columnPath } = overviewLinks(root, props);
  return (
    <OverviewWorkspace
      key={props.workspaceKey}
      {...props}
      onPeriod={(period, compare, filters) => {
        navigate({
          filters: filters ?? props.view,
          path: (filterId) => overviewPath(root, { ...period, compare, filterId }),
        });
      }}
      onColumn={(id) => {
        router.replace(columnPath(id), { scroll: false });
      }}
      planLink={planLink}
    />
  );
}

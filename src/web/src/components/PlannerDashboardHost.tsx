'use client';

import type {
  OverviewView,
  PlannerActions,
  PlannerSnapshot,
  PlannerView,
} from '@sundae/app-planner/contracts';
import type { PlannerRights } from '@sundae/app-planner/permissions';
import { PlannerWorkspace } from '@sundae/app-planner/ui/web';
import { usePathname, useRouter } from 'next/navigation';
import type { FilterNavigation } from '@/libs/PlannerNavigation';
import { overviewPath, plannerPath } from '@/libs/PlannerNavigation';
import { songsPath } from '@/libs/SongsNavigation';
import { usePlannerNavigation } from './usePlannerNavigation';

export function PlannerDashboardHost(
  props: FilterNavigation & {
    churchName: string;
    workspaceKey: string;
    rights: PlannerRights;
    snapshot: PlannerSnapshot;
    actions: PlannerActions;
    view?: PlannerView;
  },
) {
  const router = useRouter();
  const navigate = usePlannerNavigation(props, props.view?.returnTo ?? props.view);
  const root = usePathname().replace(/\/(?:templates|service-types)$/u, '');
  const library = root.replace(/\/planner$/u, '/songs');
  const links = {
    scheduleLink: `${root}/my-schedule`,
    songLink: props.actions.music
      ? (arrangementId: string) => songsPath(library, { song: arrangementId })
      : undefined,
    onOverview: (view?: OverviewView) => {
      navigate({ filters: view, path: (filterId) => overviewPath(root, { ...view, filterId }) });
    },
  };
  return (
    <PlannerWorkspace
      {...props}
      {...links}
      onNavigate={(view, options?: { replace: boolean }) => {
        navigate({
          path: (filterId) => plannerPath(root, { ...view, filterId }),
          filters: view.returnTo ?? view,
          replace: options?.replace,
        });
      }}
      monitorLink={(time, display) => {
        const query = new URLSearchParams({
          plan: props.view?.plan ?? '',
          service: time.serviceId,
          start: String(time.start),
          display,
        });
        return `${root}/monitor?${query.toString()}`;
      }}
      getMemberLink={({ plan, serviceId }) =>
        new URL(
          plannerPath(root, { tab: 'upcoming', page: 0, plan, serviceId, published: true }),
          window.location.origin,
        ).href
      }
      onTemplates={() => {
        router.push(`${root}/templates`);
      }}
      onRefresh={() => {
        router.refresh();
      }}
    />
  );
}

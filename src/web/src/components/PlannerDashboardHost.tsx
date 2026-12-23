'use client';

import type {
  OverviewView,
  PlannerActions,
  PlannerSnapshot,
  PlannerView,
} from '@sundae/app-planner/contracts';
import { PlannerWorkspace } from '@sundae/app-planner/ui/web';
import { usePathname, useRouter } from 'next/navigation';
import { overviewPath, plannerPath } from '@/libs/PlannerNavigation';
import { songsPath } from '@/libs/SongsNavigation';

export function PlannerDashboardHost(props: {
  churchName: string;
  workspaceKey: string;
  canEdit: boolean;
  canPublish: boolean;
  snapshot: PlannerSnapshot;
  actions: PlannerActions;
  view?: PlannerView;
}) {
  const router = useRouter();
  const root = usePathname().replace(/\/(?:templates|service-types)$/u, '');
  const library = root.replace(/\/planner$/u, '/songs');
  const links = {
    scheduleLink: `${root}/my-schedule`,
    songLink: props.actions.music
      ? (arrangementId: string) => songsPath(library, { song: arrangementId })
      : undefined,
    onOverview: (view?: OverviewView) => {
      router.push(overviewPath(root, view), { scroll: false });
    },
  };
  return (
    <PlannerWorkspace
      {...props}
      {...links}
      onNavigate={(view, options?: { replace: boolean }) => {
        const path = plannerPath(root, view);
        if (options?.replace) {
          router.replace(path, { scroll: false });
        } else {
          router.push(path, { scroll: false });
        }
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

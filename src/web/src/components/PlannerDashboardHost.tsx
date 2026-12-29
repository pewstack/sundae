'use client';

import type {
  OverviewView,
  PlannerActions,
  MediaActions,
  MediaResult,
  PlannerSnapshot,
  PlannerView,
} from '@sundae/app-planner/contracts';
import type { PlannerRights } from '@sundae/app-planner/permissions';
import { PlannerWorkspace } from '@sundae/app-planner/ui/web';
import { usePathname, useRouter } from 'next/navigation';
import type { PlannerLiveAccess } from '@/libs/PlannerLive';
import { plannerLiveActions } from '@/libs/PlannerLive';
import type { FilterNavigation } from '@/libs/PlannerNavigation';
import { overviewPath, plannerPath } from '@/libs/PlannerNavigation';
import { songsPath } from '@/libs/SongsNavigation';
import { usePlannerNavigation } from './usePlannerNavigation';
import { subscribeToPlans } from './usePlannerRefresh';

function libraryAccess(actions?: MediaActions) {
  return (
    actions && {
      ...actions,
      async upload(file: File, assetId?: string): Promise<MediaResult> {
        const response = await fetch('/api/planner/media', {
          method: 'POST',
          headers: {
            'X-Planner-User': actions.userId,
            'X-Planner-Church': actions.churchId,
            'X-Planner-Filename': encodeURIComponent(file.name),
            ...(assetId && { 'X-Planner-Asset': assetId }),
          },
          body: file,
        });
        switch (response.status) {
          case 201: {
            return 'ok';
          }
          case 404: {
            return 'unavailable';
          }
          case 413: {
            return 'media_size';
          }
          case 415: {
            return 'media_format';
          }
          default: {
            return 'failed';
          }
        }
      },
    }
  );
}

export function PlannerDashboardHost(
  props: FilterNavigation & {
    churchName: string;
    hasChanges?: () => Promise<boolean>;
    workspaceKey: string;
    rights: PlannerRights;
    snapshot: PlannerSnapshot;
    actions: PlannerActions;
    live?: PlannerLiveAccess;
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
      subscribeToChanges={props.hasChanges && subscribeToPlans(props.hasChanges)}
      actions={{ ...props.actions, live: props.live && plannerLiveActions(props.live) }}
      library={libraryAccess(props.actions.media)}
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
          plannerPath(root, { tab: 'upcoming', page: 0, plan, serviceId }),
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

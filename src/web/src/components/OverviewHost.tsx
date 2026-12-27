'use client';

import type {
  Overview,
  OverviewActions,
  OverviewView,
  PresetAction,
} from '@sundae/app-planner/contracts';
import type { PlannerRights } from '@sundae/app-planner/permissions';
import { OverviewWorkspace, PlannerUnavailable } from '@sundae/app-planner/ui/web';
import { usePathname, useRouter } from 'next/navigation';
import { useReducer } from 'react';
import type { FilterNavigation } from '@/libs/PlannerNavigation';
import { overviewLinks, overviewPath, plannerPath } from '@/libs/PlannerNavigation';
import { usePlannerNavigation } from './usePlannerNavigation';
import { usePlannerRefresh } from './usePlannerRefresh';

export function OverviewHost(
  props: FilterNavigation & {
    churchName: string;
    hasChanges?: () => Promise<boolean>;
    workspaceKey: string;
    rights: PlannerRights;
    overview: Overview;
    actions?: OverviewActions;
    onPreset?: PresetAction;
    view?: OverviewView;
  },
) {
  const router = useRouter();
  const root = usePathname().replace(/\/overview$/u, '');
  usePlannerRefresh(props.hasChanges);
  const navigate = usePlannerNavigation(props, props.view);
  const { planLink, columnPath } = overviewLinks(root, props);
  const { actions } = props;
  const handleCreate = actions?.create;
  const handleDraft = actions?.draft;
  const handleMatrix = actions?.matrix;
  const handlePreset = props.onPreset;
  const handleAutomatic = actions?.automatic;
  // A background refresh can replace the actions while a rotation is still pending.
  const [denied, revoke] = useReducer(
    (current: OverviewActions | null, key: string) =>
      key === props.workspaceKey && actions ? actions : current,
    null,
  );
  if (actions && denied === actions) {
    return <PlannerUnavailable />;
  }

  // Drop the dialog and the underlying roster together until the server refreshes access.
  async function guard<T>(pending: Promise<T>) {
    const result = await pending;
    if (result === 'unavailable' || result === null) {
      revoke(props.workspaceKey);
      router.refresh();
    }
    return result;
  }

  return (
    <OverviewWorkspace
      key={props.workspaceKey}
      {...props}
      onPreset={handlePreset && (async (input) => await guard(handlePreset(input)))}
      actions={
        actions && {
          draft: handleDraft && (async (request) => await guard(handleDraft(request))),
          create:
            handleCreate &&
            (async (change) => {
              const result = await guard(handleCreate(change));
              if (result === 'ok' && change.type === 'plan') {
                router.push(planLink({ tab: 'upcoming', page: 0, plan: change.plan.id }));
              }
              return result;
            }),
          mailing: actions.mailing,
          matrix:
            handleMatrix && (async (input, approval) => await guard(handleMatrix(input, approval))),
          automatic: handleAutomatic && (async (input) => await guard(handleAutomatic(input))),
          batch: async (input, fingerprint) => await guard(actions.batch(input, fingerprint)),
          copy: async (input) => await guard(actions.copy(input)),
          sources: async (plans) => await guard(actions.sources(plans)),
          choices: async (source) => await guard(actions.choices(source)),
        }
      }
      onNavigate={(view) => {
        router.push(plannerPath(root, view));
      }}
      onPeriod={(period, compare, filters, layoutId) => {
        navigate({
          filters: filters ?? props.view,
          path: (filterId) => overviewPath(root, { ...period, compare, filterId, layoutId }),
        });
      }}
      onColumn={(id) => {
        router.replace(columnPath(id), { scroll: false });
      }}
      planLink={planLink}
    />
  );
}

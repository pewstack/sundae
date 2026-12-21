'use client';

import type { PlannerActions, PlannerSnapshot, PlannerView } from '@sundae/app-planner/contracts';
import { PlannerWorkspace } from '@sundae/app-planner/ui/web';
import { usePathname, useRouter } from 'next/navigation';
import { plannerPath } from '@/libs/PlannerNavigation';

export function PlannerDashboardHost(props: {
  churchName: string;
  workspaceKey: string;
  canEdit: boolean;
  snapshot: PlannerSnapshot;
  actions: PlannerActions;
  view?: PlannerView;
}) {
  const router = useRouter();
  const pathname = usePathname();
  return (
    <PlannerWorkspace
      key={props.workspaceKey}
      {...props}
      onNavigate={(view) => {
        router.push(plannerPath(pathname.replace(/\/templates$/u, ''), view), { scroll: false });
      }}
      onTemplates={() => {
        router.push(`${pathname}/templates`);
      }}
      onRefresh={() => {
        router.refresh();
      }}
    />
  );
}

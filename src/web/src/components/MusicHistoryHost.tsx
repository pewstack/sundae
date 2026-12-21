'use client';

import type { MusicHistory } from '@sundae/app-planner/contracts';
import { HistoryWorkspace } from '@sundae/app-planner/ui/web';
import { usePathname } from 'next/navigation';
import { plannerPath } from '@/libs/PlannerNavigation';
import { usePlannerRefresh } from './usePlannerRefresh';

export function MusicHistoryHost(props: { history: MusicHistory; churchName: string }) {
  const path = usePathname();
  usePlannerRefresh();
  return (
    <HistoryWorkspace
      {...props}
      planLink={(plan, past) =>
        plannerPath(path.replace(/\/music-history$/u, ''), {
          tab: past ? 'past' : 'upcoming',
          page: 0,
          plan,
          published: true,
        })
      }
    />
  );
}

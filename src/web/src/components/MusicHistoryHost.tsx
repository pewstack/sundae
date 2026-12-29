'use client';

import type { HistoryAction } from '@sundae/app-planner/contracts';
import { HistoryWorkspace } from '@sundae/app-planner/ui/web';
import { usePathname } from 'next/navigation';
import { plannerPath } from '@/libs/PlannerNavigation';

export function MusicHistoryHost(props: { load: HistoryAction; churchName: string }) {
  const path = usePathname();
  return (
    <HistoryWorkspace
      key={path}
      {...props}
      planLink={(view) => plannerPath(path.replace(/\/music-history$/u, ''), view)}
    />
  );
}

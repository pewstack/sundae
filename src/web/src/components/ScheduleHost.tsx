'use client';

import type {
  CalendarAction,
  PersonalSchedule,
  ScheduleAction,
  Opening,
} from '@sundae/app-planner/contracts';
import { ScheduleWorkspace } from '@sundae/app-planner/ui/web';
import { usePathname, useRouter } from 'next/navigation';
import { plannerPath } from '@/libs/PlannerNavigation';
import { usePlannerRefresh } from './usePlannerRefresh';

export function ScheduleHost(props: {
  churchName: string;
  personal?: PersonalSchedule;
  accountKey?: string;
  onCalendar?: CalendarAction;
  onChange?: ScheduleAction;
  openings?: Opening[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  usePlannerRefresh();
  return (
    <ScheduleWorkspace
      {...props}
      onRefresh={() => {
        router.refresh();
      }}
      onPlan={(view) => {
        router.push(plannerPath(pathname.replace(/\/(?:my-schedule|openings)$/u, ''), view));
      }}
    />
  );
}

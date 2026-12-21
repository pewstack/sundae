'use client';

import type { PersonalSchedule, ScheduleAction, Opening } from '@sundae/app-planner/contracts';
import { ScheduleWorkspace } from '@sundae/app-planner/ui/web';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { plannerPath } from '@/libs/PlannerNavigation';

export function ScheduleHost(props: {
  churchName: string;
  personal?: PersonalSchedule;
  onChange?: ScheduleAction;
  openings?: Opening[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    function refresh() {
      if (document.visibilityState === 'visible') {
        router.refresh();
      }
    }
    window.addEventListener('focus', refresh);
    const timer = window.setInterval(refresh, 30_000);
    return () => {
      window.removeEventListener('focus', refresh);
      window.clearInterval(timer);
    };
  }, [router]);
  return (
    <ScheduleWorkspace
      {...props}
      onRefresh={() => {
        router.refresh();
      }}
      onPlan={(plan) => {
        router.push(
          plannerPath(pathname.replace(/\/(?:my-schedule|openings)$/u, ''), {
            tab: 'upcoming',
            page: 0,
            plan,
            published: Boolean(props.personal),
          }),
        );
      }}
    />
  );
}

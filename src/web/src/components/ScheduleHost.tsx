'use client';

import type {
  CalendarAction,
  PersonalSchedule,
  ScheduleAction,
  OpeningPage,
} from '@sundae/app-planner/contracts';
import { ScheduleWorkspace } from '@sundae/app-planner/ui/web';
import { useLocale } from 'next-intl';
import { usePathname, useRouter } from 'next/navigation';
import { authClient } from '@/libs/AuthClient';
import { plannerPath } from '@/libs/PlannerNavigation';
import { usePlannerRefresh } from './usePlannerRefresh';

export function ScheduleHost(props: {
  churchName: string;
  personal?: PersonalSchedule;
  accountKey?: string;
  verificationEmail?: string;
  onCalendar?: CalendarAction;
  onChange?: ScheduleAction;
  openings?: OpeningPage;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const locale = useLocale();
  const email = props.verificationEmail;
  usePlannerRefresh();
  return (
    <ScheduleWorkspace
      {...props}
      onVerifyEmail={
        email
          ? async () => {
              const result = await authClient.sendVerificationEmail({
                email,
                fetchOptions: { headers: { 'Accept-Language': locale } },
              });
              return result.data?.status ?? false;
            }
          : undefined
      }
      onRefresh={() => {
        router.refresh();
      }}
      onPersonalPage={(page) => {
        router.push(plannerPath(pathname, { tab: 'upcoming', page }));
      }}
      onOpenings={(view) => {
        router.push(plannerPath(pathname, { tab: 'upcoming', ...view }));
      }}
      onPlan={(view) => {
        router.push(plannerPath(pathname.replace(/\/(?:my-schedule|openings)$/u, ''), view));
      }}
    />
  );
}

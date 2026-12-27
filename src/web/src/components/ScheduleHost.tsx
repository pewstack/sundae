'use client';

import type {
  CalendarAction,
  CommunicationActions,
  Communications,
  PersonalSchedule,
  ScheduleAction,
  SubstituteAction,
  OpeningPage,
} from '@sundae/app-planner/contracts';
import { ScheduleWorkspace } from '@sundae/app-planner/ui/web';
import { useLocale } from 'next-intl';
import { usePathname, useRouter } from 'next/navigation';
import { authClient } from '@/libs/AuthClient';
import { plannerPath } from '@/libs/PlannerNavigation';
import { changePlannerPush } from './PlannerPush';
import { usePlannerRefresh } from './usePlannerRefresh';

export function ScheduleHost(props: {
  churchName: string;
  hasChanges?: () => Promise<boolean>;
  personal?: PersonalSchedule;
  accountKey?: string;
  verificationEmail?: string;
  onCalendar?: CalendarAction;
  onSubstitutes?: SubstituteAction;
  communications?: Communications | null;
  communication?: CommunicationActions;
  onChange?: ScheduleAction;
  openings?: OpeningPage;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const locale = useLocale();
  const { communication } = props;
  const email = props.verificationEmail;
  usePlannerRefresh(props.hasChanges);
  return (
    <ScheduleWorkspace
      key={props.accountKey}
      {...props}
      onPush={
        communication?.pushKey
          ? async (enable) => await changePlannerPush(communication, enable)
          : undefined
      }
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
      onCombined={(combined) => {
        router.push(combined ? `${pathname}?combined=1` : pathname);
      }}
      onPersonalPage={(page) => {
        const path = plannerPath(pathname, { tab: 'upcoming', page });
        router.push(
          props.personal?.combined ? `${path}${path.includes('?') ? '&' : '?'}combined=1` : path,
        );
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

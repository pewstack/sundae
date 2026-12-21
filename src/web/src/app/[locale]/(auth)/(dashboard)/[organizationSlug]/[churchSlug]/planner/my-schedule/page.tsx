import { setRequestLocale } from 'next-intl/server';
import { ScheduleHost } from '@/components/ScheduleHost';
import { getScheduleAccess } from '@/libs/PlannerAccess';

export default async function MySchedulePage(props: { params: Promise<{ locale: string }> }) {
  const params = await props.params;
  // oxlint-disable-next-line typescript/no-deprecated -- Keep the shared locale page contract.
  setRequestLocale(params.locale);
  const access = await getScheduleAccess(params, 'personal');
  return <ScheduleHost {...access} />;
}

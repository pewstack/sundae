import { setRequestLocale } from 'next-intl/server';
import { ScheduleHost } from '@/components/ScheduleHost';
import { getScheduleAccess } from '@/libs/PlannerAccess';
import { plannerView } from '@/libs/PlannerNavigation';

export default async function MySchedulePage(props: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await props.params;
  // oxlint-disable-next-line typescript/no-deprecated -- Keep the shared locale page contract.
  setRequestLocale(params.locale);
  const query = await props.searchParams;
  const { page } = plannerView(query);
  const access = await getScheduleAccess(params, {
    personalPage: page,
    combined: query.combined === '1',
  });
  return <ScheduleHost {...access} />;
}

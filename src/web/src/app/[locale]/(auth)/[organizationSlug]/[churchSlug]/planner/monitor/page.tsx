import { setRequestLocale } from 'next-intl/server';
import { PlannerMessages } from '@/components/ClientMessages';
import { PlannerLiveMonitor } from '@/components/PlannerLiveMonitor';
import { getLiveMonitorAccess } from '@/libs/PlannerAccess';

export default async function LiveMonitorPage(props: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await props.params;
  // oxlint-disable-next-line typescript/no-deprecated -- Keep the shared locale page contract.
  setRequestLocale(params.locale);
  const access = await getLiveMonitorAccess(params, await props.searchParams);
  return (
    <PlannerMessages>
      <PlannerLiveMonitor key={JSON.stringify([access.display, access.time])} {...access} />
    </PlannerMessages>
  );
}

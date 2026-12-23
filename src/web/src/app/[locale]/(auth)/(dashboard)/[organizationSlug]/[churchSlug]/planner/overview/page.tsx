import { setRequestLocale } from 'next-intl/server';
import { OverviewHost } from '@/components/OverviewHost';
import { getOverviewAccess } from '@/libs/PlannerAccess';
import { overviewView } from '@/libs/PlannerNavigation';

export default async function OverviewPage(props: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await props.params;
  // oxlint-disable-next-line typescript/no-deprecated -- Keep the shared locale page contract.
  setRequestLocale(params.locale);
  const view = overviewView(await props.searchParams);
  const access = await getOverviewAccess(params, view);
  return <OverviewHost {...access} view={view} />;
}

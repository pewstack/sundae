import { setRequestLocale } from 'next-intl/server';
import { PlannerDashboardHost } from '@/components/PlannerDashboardHost';
import { getPlannerAccess } from '@/libs/PlannerAccess';
import { plannerView } from '@/libs/PlannerNavigation';

export default async function PlansPage(props: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await props.params;
  // oxlint-disable-next-line typescript/no-deprecated -- Keep the shared locale page contract.
  setRequestLocale(params.locale);
  const view = plannerView(await props.searchParams);
  const access = await getPlannerAccess(params, view);
  return <PlannerDashboardHost {...access} view={view} />;
}

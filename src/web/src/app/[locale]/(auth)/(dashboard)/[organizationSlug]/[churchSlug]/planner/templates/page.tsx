import { setRequestLocale } from 'next-intl/server';
import { PlannerDashboardHost } from '@/components/PlannerDashboardHost';
import { getPlannerAccess } from '@/libs/PlannerAccess';

export default async function TemplatesPage(props: { params: Promise<{ locale: string }> }) {
  const params = await props.params;
  // oxlint-disable-next-line typescript/no-deprecated -- Keep the shared locale page contract.
  setRequestLocale(params.locale);
  const access = await getPlannerAccess(params, 'templates');
  return <PlannerDashboardHost {...access} />;
}

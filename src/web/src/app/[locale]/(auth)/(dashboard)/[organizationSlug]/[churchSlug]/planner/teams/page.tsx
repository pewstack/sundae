import { MinistryWorkspace } from '@sundae/app-planner/ui/web';
import { setRequestLocale } from 'next-intl/server';
import { getMinistryAccess } from '@/libs/PlannerAccess';

export default async function MinistryTeamsPage(props: { params: Promise<{ locale: string }> }) {
  const params = await props.params;
  // oxlint-disable-next-line typescript/no-deprecated -- Keep the shared locale page contract.
  setRequestLocale(params.locale);
  return <MinistryWorkspace {...await getMinistryAccess(params)} />;
}

import { Services } from '@sundae/app-planner/ui/web';
import type { DashboardParams } from '@/libs/DashboardContext';
import { getServicesAccess } from '@/libs/PlannerAccess';

export default async function ServicesPage(props: {
  params: Promise<DashboardParams>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const access = await getServicesAccess(await props.params, await props.searchParams);
  return <Services {...access} />;
}

import { ServiceTypes } from '@sundae/app-planner/ui/web';
import type { DashboardParams } from '@/libs/DashboardContext';
import { getPlannerAccess } from '@/libs/PlannerAccess';

export default async function ServiceTypesPage(props: { params: Promise<DashboardParams> }) {
  const { churchName, snapshot, onSave } = await getPlannerAccess(await props.params);
  return <ServiceTypes churchName={churchName} snapshot={snapshot} onSave={onSave} />;
}

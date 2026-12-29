import { plannerApp } from '@sundae/app-planner/definition';
import { notFound } from 'next/navigation';
import { appMenus } from '@/libs/AppMenus';
import { appCatalog } from '@/libs/Apps';
import type { DashboardParams } from '@/libs/DashboardContext';
import { getWorkspace } from '@/libs/DashboardContext';
import { churchPath } from '@/libs/DashboardPaths';
import { redirect } from '@/libs/I18nNavigation';

export default async function PlannerPage(props: { params: Promise<DashboardParams> }) {
  const params = await props.params;
  const { churchRoot } = await getWorkspace(params);
  if (!appCatalog.offers(plannerApp.id) || !churchRoot) {
    notFound();
  }
  return redirect({
    href: churchPath(churchRoot, appMenus.planner.sections[0].path),
    locale: params.locale,
  });
}

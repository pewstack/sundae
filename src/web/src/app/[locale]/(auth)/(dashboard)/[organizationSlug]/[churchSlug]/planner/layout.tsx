import { plannerApp } from '@sundae/app-planner/definition';
import { createPlannerMetadata } from '@sundae/app-planner/ui';
import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { appCatalog } from '@/libs/Apps';

export async function generateMetadata() {
  const t = await getTranslations('Planner');
  return createPlannerMetadata({ t });
}

export default function PlannerLayout(props: { children: React.ReactNode }): React.ReactNode {
  if (!appCatalog.offers(plannerApp.id)) {
    notFound();
  }
  return props.children;
}

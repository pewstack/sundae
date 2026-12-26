import { plannerApp } from '@sundae/app-planner/definition';
import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { PlannerMessages } from '@/components/ClientMessages';
import { appCatalog } from '@/libs/Apps';

export async function generateMetadata() {
  const t = await getTranslations();
  return {
    manifest: '/api/planner/manifest.webmanifest',
    title: t(plannerApp.nameTransKey),
    description: t(plannerApp.descriptionTransKey),
  };
}

export default function PlannerLayout(props: { children: React.ReactNode }): React.ReactNode {
  if (!appCatalog.offers(plannerApp.id)) {
    notFound();
  }
  return <PlannerMessages>{props.children}</PlannerMessages>;
}

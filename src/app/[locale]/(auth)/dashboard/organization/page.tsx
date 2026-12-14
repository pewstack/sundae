import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { OrganizationDashboard } from '@/components/OrganizationDashboard';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Organization');

  return {
    title: t('meta_title'),
    description: t('meta_description'),
  };
}

export default function OrganizationPage() {
  return <OrganizationDashboard />;
}

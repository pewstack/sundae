import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { OrganizationDashboard } from '@/components/OrganizationDashboard';

type OrganizationPageProps = {
  params: Promise<{ locale: string }>;
};

export async function generateMetadata(props: OrganizationPageProps): Promise<Metadata> {
  const { locale } = await props.params;
  const t = await getTranslations({
    locale,
    namespace: 'Organization',
  });

  return {
    title: t('meta_title'),
    description: t('meta_description'),
  };
}

export default async function OrganizationPage(props: OrganizationPageProps) {
  const { locale } = await props.params;
  setRequestLocale(locale);

  return <OrganizationDashboard />;
}

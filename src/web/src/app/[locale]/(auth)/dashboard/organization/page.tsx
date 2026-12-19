import { setRequestLocale } from 'next-intl/server';
import { OrganizationDashboardHost } from '@/components/OrganizationDashboardHost';

export default async function OrganizationPage(props: { params: Promise<{ locale: string }> }) {
  const { locale } = await props.params;
  // oxlint-disable-next-line typescript/no-deprecated -- Keep the shared locale page contract.
  setRequestLocale(locale);

  return <OrganizationDashboardHost />;
}

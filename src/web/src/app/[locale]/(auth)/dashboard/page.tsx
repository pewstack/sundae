import { setRequestLocale } from 'next-intl/server';
import { appMenus } from '@/libs/AppMenus';
import { redirect } from '@/libs/I18nNavigation';

export default async function DashboardPage(props: { params: Promise<{ locale: string }> }) {
  const { locale } = await props.params;
  // oxlint-disable-next-line typescript/no-deprecated -- Keep the shared locale page contract.
  setRequestLocale(locale);
  return redirect({ href: appMenus.organizations.path, locale });
}

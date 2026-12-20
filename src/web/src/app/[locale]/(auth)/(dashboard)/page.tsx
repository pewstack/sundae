import { setRequestLocale } from 'next-intl/server';
import { appMenus } from '@/libs/AppMenus';
import { getDashboardSession } from '@/libs/DashboardContext';
import { redirect } from '@/libs/I18nNavigation';
import { getLandingPath } from '@/libs/WorkspaceSelection';

export default async function DashboardPage(props: { params: Promise<{ locale: string }> }) {
  const { locale } = await props.params;
  // oxlint-disable-next-line typescript/no-deprecated -- Keep the shared locale page contract.
  setRequestLocale(locale);
  const { user } = await getDashboardSession(locale);
  const destination = await getLandingPath(user.id);
  return redirect({ href: destination ?? appMenus.organizations.path, locale });
}

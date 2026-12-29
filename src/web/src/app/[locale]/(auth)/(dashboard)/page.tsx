import { appMenus } from '@/libs/AppMenus';
import { getDashboardSession } from '@/libs/DashboardContext';
import { redirect } from '@/libs/I18nNavigation';
import { getLandingPath } from '@/libs/WorkspaceSelection';

export default async function DashboardPage(props: { params: Promise<{ locale: string }> }) {
  const { locale } = await props.params;
  const { user } = await getDashboardSession(locale);
  const destination = await getLandingPath(user.id);
  return redirect({ href: destination ?? appMenus.organizations.path, locale });
}

import { setRequestLocale } from 'next-intl/server';
import { appMenus } from '@/libs/AppMenus';
import {
  getDashboardSession,
  getLandingPath,
  redirectWorkspaceLink,
} from '@/libs/DashboardContext';

export default async function DashboardPage(props: { params: Promise<{ locale: string }> }) {
  const { locale } = await props.params;
  // oxlint-disable-next-line typescript/no-deprecated -- Keep the shared locale page contract.
  setRequestLocale(locale);
  const { user } = await getDashboardSession(locale);
  const destination = await getLandingPath(user.id);
  return await redirectWorkspaceLink(locale, destination ?? appMenus.organizations.path);
}

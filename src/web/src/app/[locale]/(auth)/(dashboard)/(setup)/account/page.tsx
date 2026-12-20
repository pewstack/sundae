import { UserProfile } from '@sundae/app-users/ui/web';
import { setRequestLocale } from 'next-intl/server';
import { getDashboardSession } from '@/libs/DashboardContext';

export default async function AccountPage(props: { params: Promise<{ locale: string }> }) {
  const { locale } = await props.params;
  // oxlint-disable-next-line typescript/no-deprecated -- Keep the shared locale page contract.
  setRequestLocale(locale);
  const { user } = await getDashboardSession(locale);
  return <UserProfile user={user} />;
}

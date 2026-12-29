import { UserProfile } from '@sundae/app-users/ui/web';
import { getDashboardSession } from '@/libs/DashboardContext';

export default async function AccountPage(props: { params: Promise<{ locale: string }> }) {
  const { locale } = await props.params;
  const { user } = await getDashboardSession(locale);
  return <UserProfile user={user} />;
}

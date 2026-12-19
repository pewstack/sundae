import { UserProfile } from '@sundae/app-users/ui/web';
import { setRequestLocale } from 'next-intl/server';
import { headers } from 'next/headers';
import { auth } from '@/libs/Auth';

export default async function UserProfilePage(props: { params: Promise<{ locale: string }> }) {
  const { locale } = await props.params;
  // oxlint-disable-next-line typescript/no-deprecated -- Keep the shared locale page contract.
  setRequestLocale(locale);
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session) {
    return null;
  }

  return <UserProfile user={session.user} />;
}

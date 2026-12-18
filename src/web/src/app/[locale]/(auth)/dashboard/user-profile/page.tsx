import { getTranslations, setRequestLocale } from 'next-intl/server';
import { headers } from 'next/headers';
import { UserAvatar } from '@/components/UserAvatar';
import { auth } from '@/libs/Auth';

export default async function UserProfilePage(props: { params: Promise<{ locale: string }> }) {
  const { locale } = await props.params;
  // oxlint-disable-next-line typescript/no-deprecated -- Keep the shared locale page contract.
  setRequestLocale(locale);
  const t = await getTranslations('UserProfile');
  const dashboard = await getTranslations('DashboardLayout');
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return null;
  }

  return (
    <div className="my-8 flex flex-wrap items-center gap-5">
      <h1 className="basis-full text-heading-1 text-heading">{dashboard('user_profile_link')}</h1>
      <UserAvatar user={session.user} className="size-24 [&>span]:text-heading-2" />
      <dl className="grid min-w-0 flex-1 basis-48 grid-cols-[auto_1fr] gap-x-4 gap-y-1 wrap-anywhere">
        <dt className="text-subtle-foreground">{t('name_label')}</dt>
        <dd>{session.user.name}</dd>
        <dt className="text-subtle-foreground">{t('email_label')}</dt>
        <dd>{session.user.email}</dd>
      </dl>
    </div>
  );
}

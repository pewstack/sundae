import { getTranslations, setRequestLocale } from 'next-intl/server';
import { headers } from 'next/headers';
import { auth } from '@/libs/Auth';

export default async function UserProfilePage(props: { params: Promise<{ locale: string }> }) {
  const { locale } = await props.params;
  setRequestLocale(locale);
  const t = await getTranslations('UserProfile');
  const session = await auth.api.getSession({ headers: await headers() });

  return (
    <div className="my-6 lg:-ml-12">
      <p>
        {t('name_label')}
        {': '}
        {session?.user.name}
      </p>
      <p>
        {t('email_label')}
        {': '}
        {session?.user.email}
      </p>
    </div>
  );
}

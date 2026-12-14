import { getTranslations } from 'next-intl/server';
import { headers } from 'next/headers';
import { auth } from '@/libs/Auth';
import { Sponsors } from './Sponsors';

export const Hello = async () => {
  const t = await getTranslations('Dashboard');
  const session = await auth.api.getSession({ headers: await headers() });

  return (
    <>
      <p>
        {`👋 `}
        {t('hello_message', {
          email: session?.user.email ?? '',
        })}
      </p>
      <Sponsors />
    </>
  );
};

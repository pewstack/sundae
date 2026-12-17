import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';
import { headers } from 'next/headers';
import { LocaleSwitcher } from '@/components/LocaleSwitcher';
import { SignOutButton } from '@/components/SignOutButton';
import { auth } from '@/libs/Auth';
import { Link, redirect } from '@/libs/I18nNavigation';
import { BaseTemplate } from '@/templates/BaseTemplate';

type DashboardLayoutProps = {
  children: React.ReactNode;
};

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('DashboardLayout');

  return {
    title: t('meta_title'),
    description: t('meta_description'),
  };
}

export default async function DashboardLayout(props: DashboardLayoutProps) {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session) {
    const locale = await getLocale();
    redirect({ href: '/sign-in', locale });
  }

  const t = await getTranslations('DashboardLayout');

  return (
    <BaseTemplate
      leftNav={
        <>
          <li>
            <Link href="/dashboard/" className="border-none text-gray-700 hover:text-gray-900">
              {t('dashboard_link')}
            </Link>
          </li>
          <li>
            <Link
              href="/dashboard/user-profile/"
              className="border-none text-gray-700 hover:text-gray-900"
            >
              {t('user_profile_link')}
            </Link>
          </li>
          <li>
            <Link
              href="/dashboard/organization/"
              className="border-none text-gray-700 hover:text-gray-900"
            >
              {t('organization_link')}
            </Link>
          </li>
          <li>
            <Link
              href="/dashboard/churches/"
              className="border-none text-gray-700 hover:text-gray-900"
            >
              {t('churches_link')}
            </Link>
          </li>
        </>
      }
      rightNav={
        <>
          <li>
            <SignOutButton className="border-none text-gray-700 hover:text-gray-900">
              {t('sign_out')}
            </SignOutButton>
          </li>

          <li>
            <LocaleSwitcher />
          </li>
        </>
      }
    >
      {props.children}
    </BaseTemplate>
  );
}

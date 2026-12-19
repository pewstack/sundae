import { NavLink } from '@sundae/ui-web/navigation';
import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';
import { headers } from 'next/headers';
import { LocaleSwitcher } from '@/components/LocaleSwitcher';
import { SignOutButton } from '@/components/SignOutButton';
import { UserAvatar } from '@/components/UserAvatar';
import { auth } from '@/libs/Auth';
import { redirect } from '@/libs/I18nNavigation';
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
            <NavLink href="/dashboard">{t('dashboard_link')}</NavLink>
          </li>
          <li>
            <NavLink href="/dashboard/user-profile">
              {session?.user.image && <UserAvatar user={session.user} className="size-7" />}
              {t('user_profile_link')}
            </NavLink>
          </li>
          <li>
            <NavLink href="/dashboard/organization">{t('organization_link')}</NavLink>
          </li>
          <li>
            <NavLink href="/dashboard/churches">{t('churches_link')}</NavLink>
          </li>
        </>
      }
      rightNav={
        <>
          <li>
            <SignOutButton className="inline-flex min-h-11 items-center hover:text-primary">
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

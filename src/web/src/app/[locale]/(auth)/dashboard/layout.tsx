import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';
import { headers } from 'next/headers';
import { DashboardWorkspace } from '@/components/DashboardWorkspace';
import { auth, getSession } from '@/libs/Auth';
import { getDashboardMenu } from '@/libs/DashboardMenu';
import { redirect } from '@/libs/I18nNavigation';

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
  const requestHeaders = await headers();
  const session = await getSession();

  if (!session) {
    const locale = await getLocale();
    return redirect({ href: '/sign-in', locale });
  }

  const organizationId = session.session.activeOrganizationId ?? null;
  const [menu, invitations] = await Promise.all([
    getDashboardMenu(),
    session.user.emailVerified ? auth.api.listUserInvitations({ headers: requestHeaders }) : [],
  ]);
  const { id, name, email, image } = session.user;

  return (
    <DashboardWorkspace
      key={JSON.stringify([id, organizationId, menu.activeChurchId])}
      menu={menu}
      user={{ id, name, email, image }}
      invitations={invitations
        .filter((invitation) => invitation.expiresAt > new Date())
        .map((invitation) => ({
          id: invitation.id,
          organizationName: invitation.organizationName,
        }))}
    >
      {props.children}
    </DashboardWorkspace>
  );
}

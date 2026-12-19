import { createAcceptInvitationMetadata } from '@sundae/app-organizations/ui';
import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';
import { headers } from 'next/headers';
import { AcceptInvitationHost } from '@/components/AcceptInvitationHost';
import { auth } from '@/libs/Auth';
import { redirect } from '@/libs/I18nNavigation';

type AcceptInvitationPageProps = {
  params: Promise<{ invitationId: string }>;
};

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const t = await getTranslations({ locale, namespace: 'AcceptInvitation' });

  return createAcceptInvitationMetadata({ t });
}

export default async function AcceptInvitationPage(props: AcceptInvitationPageProps) {
  const { invitationId } = await props.params;
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session) {
    const locale = await getLocale();
    redirect({ href: '/sign-in', locale });
  }

  return <AcceptInvitationHost invitationId={invitationId} />;
}

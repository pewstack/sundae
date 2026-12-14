import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';
import { headers } from 'next/headers';
import { AcceptInvitationForm } from '@/components/AcceptInvitationForm';
import { auth } from '@/libs/Auth';
import { redirect } from '@/libs/I18nNavigation';

type AcceptInvitationPageProps = {
  params: Promise<{ invitationId: string }>;
};

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('AcceptInvitation');

  return {
    title: t('meta_title'),
  };
}

export default async function AcceptInvitationPage(props: AcceptInvitationPageProps) {
  const { invitationId } = await props.params;
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session) {
    const locale = await getLocale();
    redirect({ href: '/sign-in', locale });
  }

  return <AcceptInvitationForm invitationId={invitationId} />;
}

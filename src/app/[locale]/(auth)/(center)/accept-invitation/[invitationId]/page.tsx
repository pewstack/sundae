import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { headers } from 'next/headers';
import { AcceptInvitationForm } from '@/components/AcceptInvitationForm';
import { auth } from '@/libs/Auth';
import { redirect } from '@/libs/I18nNavigation';

type AcceptInvitationPageProps = {
  params: Promise<{ locale: string; invitationId: string }>;
};

export async function generateMetadata(props: AcceptInvitationPageProps): Promise<Metadata> {
  const { locale } = await props.params;
  const t = await getTranslations({
    locale,
    namespace: 'AcceptInvitation',
  });

  return {
    title: t('meta_title'),
  };
}

export default async function AcceptInvitationPage(props: AcceptInvitationPageProps) {
  const { locale, invitationId } = await props.params;
  setRequestLocale(locale);
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session) {
    redirect({ href: '/sign-in', locale });
  }

  return <AcceptInvitationForm invitationId={invitationId} />;
}

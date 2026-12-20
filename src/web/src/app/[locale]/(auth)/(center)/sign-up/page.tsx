import { createSignUpMetadata } from '@sundae/app-users/ui';
import { SignUpForm } from '@sundae/app-users/ui/web';
import { sundaeConfig } from '@sundae/config';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { dashboardReturnTo } from '@/libs/DashboardPaths';
import { redirect } from '@/libs/I18nNavigation';
import { findAuthInvitation, invitationNeedsSignUp } from '@/libs/Invitations';

type SignUpPageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ invitation?: string; returnTo?: string }>;
};

export async function generateMetadata(props: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await props.params;
  const t = await getTranslations({ locale, namespace: 'SignUp' });

  return createSignUpMetadata({ t });
}

export default async function SignUpPage(props: SignUpPageProps) {
  const { locale } = await props.params;
  const { invitation: invitationId, returnTo } = await props.searchParams;
  const invitation = await findAuthInvitation(invitationId);

  // An invitation is the one way in once a deployment has closed signup.
  if (!invitation && !sundaeConfig.settings.allowSignup) {
    redirect({ href: '/sign-in', locale });
  }

  // The invited address may already have an account, and then there is
  // nothing to create: it signs in instead.
  if (invitation && !(await invitationNeedsSignUp(invitation))) {
    redirect({ href: { pathname: '/sign-in', query: { invitation: invitation.id } }, locale });
  }

  return <SignUpForm returnTo={dashboardReturnTo(returnTo)} invitation={invitation ?? undefined} />;
}

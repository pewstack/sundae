import { createSignInMetadata } from '@sundae/app-users/ui';
import { SignInForm } from '@sundae/app-users/ui/web';
import { sundaeConfig } from '@sundae/config';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { dashboardReturnTo } from '@/libs/DashboardPaths';
import { Env } from '@/libs/Env';
import { findAuthInvitation, invitationNeedsSignUp } from '@/libs/Invitations';

type SignInPageProps = {
  searchParams: Promise<{ invitation?: string; returnTo?: string }>;
};

export async function generateMetadata(props: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await props.params;
  const t = await getTranslations({ locale, namespace: 'SignIn' });

  return createSignInMetadata({ t });
}

export default async function SignInPage(props: SignInPageProps) {
  const { invitation: invitationId, returnTo } = await props.searchParams;
  const invitation = await findAuthInvitation(invitationId);
  // An invitation opens registration to the address it names, and only while
  // that address has no account of its own.
  const allowSignup = invitation
    ? await invitationNeedsSignUp(invitation)
    : sundaeConfig.settings.allowSignup;

  return (
    <SignInForm
      allowSignup={allowSignup}
      returnTo={dashboardReturnTo(returnTo)}
      invitation={invitation ?? undefined}
      showSampleCredentials={Env.NEXT_PUBLIC_DEMO_MODE}
    />
  );
}

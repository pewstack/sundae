import { createSignInMetadata } from '@sundae/app-users/ui';
import { SignInForm } from '@sundae/app-users/ui/web';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

export async function generateMetadata(props: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await props.params;
  const t = await getTranslations({ locale, namespace: 'SignIn' });

  return createSignInMetadata({ t });
}

export default function SignInPage() {
  return <SignInForm />;
}

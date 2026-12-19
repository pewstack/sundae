import { createSignUpMetadata } from '@sundae/app-users/ui';
import { SignUpForm } from '@sundae/app-users/ui/web';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

export async function generateMetadata(props: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await props.params;
  const t = await getTranslations({ locale, namespace: 'SignUp' });

  return createSignUpMetadata({ t });
}

export default function SignUpPage() {
  return <SignUpForm />;
}

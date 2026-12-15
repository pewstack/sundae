import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { SignInForm } from '@/components/SignInForm';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('SignIn');

  return {
    title: t('meta_title'),
    description: t('meta_description'),
  };
}

export default function SignInPage() {
  return <SignInForm />;
}

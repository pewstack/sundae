import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { SignUpForm } from '@/components/SignUpForm';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('SignUp');

  return {
    title: t('meta_title'),
    description: t('meta_description'),
  };
}

export default function SignUpPage() {
  return <SignUpForm />;
}

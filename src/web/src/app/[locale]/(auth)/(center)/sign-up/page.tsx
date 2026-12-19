import { createSignUpMetadata, SignUpForm } from '@sundae/app-users/ui';
import type { Metadata } from 'next';

export async function generateMetadata(props: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await props.params;

  return await createSignUpMetadata({ locale });
}

export default function SignUpPage() {
  return <SignUpForm />;
}

import { createSignInMetadata, SignInForm } from '@sundae/app-users/ui';
import type { Metadata } from 'next';

export async function generateMetadata(props: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await props.params;

  return await createSignInMetadata({ locale });
}

export default function SignInPage() {
  return <SignInForm />;
}

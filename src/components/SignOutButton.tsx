'use client';

import { authClient } from '@/libs/AuthClient';
import { useRouter } from '@/libs/I18nNavigation';

export const SignOutButton = (props: { className?: string; children: React.ReactNode }) => {
  const router = useRouter();

  const handleSignOut = async () => {
    await authClient.signOut();
    router.push('/');
    router.refresh();
  };

  return (
    <button className={props.className} onClick={handleSignOut} type="button">
      {props.children}
    </button>
  );
};

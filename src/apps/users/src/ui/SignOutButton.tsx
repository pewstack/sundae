'use client';

import { useAppNavigation } from '@sundae/design-system/navigation';
import { useUsersAuth } from './AuthActions';

export const SignOutButton = (props: { className?: string; children: React.ReactNode }) => {
  const { router } = useAppNavigation();
  const auth = useUsersAuth();

  const handleSignOut = async () => {
    await auth.signOut();
    router.push('/');
    router.refresh();
  };

  return (
    <button className={props.className} onClick={handleSignOut} type="button">
      {props.children}
    </button>
  );
};

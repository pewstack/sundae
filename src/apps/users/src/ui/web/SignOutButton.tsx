'use client';

import { useAppNavigation } from '@sundae/libs/navigation';
import { useUsersAuth } from '../AuthActions';

export const SignOutButton = (props: React.ComponentProps<'button'>) => {
  const { router } = useAppNavigation();
  const auth = useUsersAuth();

  const handleSignOut = async (event: React.MouseEvent<HTMLButtonElement>) => {
    props.onClick?.(event);
    if (event.defaultPrevented) {
      return;
    }
    await auth.signOut();
    router.push('/');
    router.refresh();
  };

  return <button {...props} onClick={handleSignOut} type="button" />;
};

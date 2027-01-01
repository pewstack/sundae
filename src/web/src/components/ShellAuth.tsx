'use client';

import type { UsersAuthActions } from '@sundae/app-users/contracts';
import { UsersAuthProvider } from '@sundae/app-users/ui';
import { authClient } from '@/libs/AuthClient';

const actions: UsersAuthActions = {
  signIn: async (credentials) => await authClient.signIn.email(credentials),
  signUp: async (input) => await authClient.signUp.email(input),
  sendVerificationEmail: async ({ email, locale }) => {
    const result = await authClient.sendVerificationEmail({
      email,
      fetchOptions: { headers: { 'Accept-Language': locale } },
    });
    return result.data?.status ?? false;
  },
  signOut: async () => {
    await authClient.signOut();
  },
};

/**
 * Lends this client's Better Auth calls to the users app, so its forms stay
 * free of the auth library the client happens to run.
 * @param props - Component props.
 * @param props.children - The tree that may authenticate.
 * @returns The children, with this client's authentication available to them.
 */
export const ShellAuth = (props: { children: React.ReactNode }) => (
  <UsersAuthProvider actions={actions}>{props.children}</UsersAuthProvider>
);

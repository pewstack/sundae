'use client';

import { clearDownloads, watchDownloads } from '@sundae/app-songs/ui/web';
import type { UsersAuthActions } from '@sundae/app-users/contracts';
import { UsersAuthProvider } from '@sundae/app-users/ui';
import { useEffect } from 'react';
import { authClient } from '@/libs/AuthClient';
import { downloadHost } from '@/libs/SongsDownloads';

const actions: UsersAuthActions = {
  signIn: async (credentials) => {
    const result = await authClient.signIn.email(credentials);
    if (!result.error) {
      await clearDownloads().catch(() => null);
    }
    return result;
  },
  signUp: async (input) => {
    const result = await authClient.signUp.email(input);
    if (!result.error) {
      await clearDownloads().catch(() => null);
    }
    return result;
  },
  signOut: async () => {
    await authClient.signOut();
    await clearDownloads().catch(() => null);
  },
};

/**
 * Lends this client's Better Auth calls to the users app, so its forms stay
 * free of the auth library the client happens to run.
 * @param props - Component props.
 * @param props.children - The tree that may authenticate.
 * @returns The children, with this client's authentication available to them.
 */
export const ShellAuth = (props: { children: React.ReactNode }) => {
  useEffect(() => watchDownloads(downloadHost), []);
  return <UsersAuthProvider actions={actions}>{props.children}</UsersAuthProvider>;
};

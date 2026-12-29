'use client';

import { createContext, useContext } from 'react';
import type { UsersAuthActions } from '../contracts';

const AuthActionsContext = createContext<UsersAuthActions | null>(null);

/**
 * Lends a client's authentication to this app's forms. Mount it once, above
 * anything that signs a user in or out.
 * @param props - Provider props.
 * @param props.actions - The client's sign-in, sign-up and sign-out calls.
 * @param props.children - The tree that may authenticate.
 * @returns The children, with authentication available to them.
 */
export const UsersAuthProvider = (props: {
  actions: UsersAuthActions;
  children: React.ReactNode;
}) => (
  <AuthActionsContext.Provider value={props.actions}>{props.children}</AuthActionsContext.Provider>
);

/**
 * Reads the current client's authentication.
 * @returns The sign-in, sign-up and sign-out calls.
 * @throws {Error} When no `UsersAuthProvider` is mounted above the caller.
 */
export const useUsersAuth = () => {
  const actions = useContext(AuthActionsContext);

  if (!actions) {
    throw new Error('Mount a UsersAuthProvider above anything that authenticates');
  }

  return actions;
};

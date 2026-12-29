'use client';

import { createContext, useContext } from 'react';

/** The subset of a router an app package may drive. */
export type AppRouter = {
  push: (href: string) => void;
  replace: (href: string) => void;
  refresh: () => void;
  back: () => void;
};

/** Props every client's link component accepts. */
export type AppLinkProps = {
  href: string;
  children: React.ReactNode;
  className?: string;
  title?: string;
  'aria-current'?: 'page';
};

/**
 * Localized navigation a client lends to the app packages it renders. Apps
 * never import a router directly, which is what keeps them free of the
 * client's routing library.
 */
export type AppNavigation = {
  Link: React.ComponentType<AppLinkProps>;
  pathname: string;
  router: AppRouter;
};

const NavigationContext = createContext<AppNavigation | null>(null);

/**
 * Lends a client's navigation to everything below it. Mount it once, at the
 * root of the locale segment, from a client component that calls the routing
 * hooks itself.
 * @param props - Provider props.
 * @param props.navigation - The client's link component, current path and router.
 * @param props.children - The tree that may navigate.
 * @returns The children, with navigation available to them.
 */
export const NavigationProvider = (props: {
  navigation: AppNavigation;
  children: React.ReactNode;
}) => (
  <NavigationContext.Provider value={props.navigation}>{props.children}</NavigationContext.Provider>
);

/**
 * Reads the current client's navigation.
 * @returns The link component, the current path and the router.
 * @throws {Error} When no `NavigationProvider` is mounted above the caller.
 */
export const useAppNavigation = () => {
  const navigation = useContext(NavigationContext);

  if (!navigation) {
    throw new Error('Mount a NavigationProvider above anything that navigates');
  }

  return navigation;
};

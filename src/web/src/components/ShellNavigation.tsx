'use client';

import { NavigationProvider } from '@sundae/design-system/navigation';
import { Link, usePathname, useRouter } from '@/libs/I18nNavigation';

/**
 * Lends this client's localized navigation to the app packages it renders, so
 * an app can link and redirect without knowing which router the client runs.
 * @param props Component props.
 * @param props.children The tree that may navigate.
 * @returns The children, with this client's navigation available to them.
 */
export const ShellNavigation = (props: { children: React.ReactNode }) => {
  const pathname = usePathname();
  const router = useRouter();

  return (
    <NavigationProvider navigation={{ Link, pathname, router }}>
      {props.children}
    </NavigationProvider>
  );
};

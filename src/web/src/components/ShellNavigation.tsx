'use client';

import { Surface } from '@sundae/design-system/components/surface';
import { NavigationProvider } from '@sundae/libs/navigation';
import type { AppPalette } from '@sundae/libs/registry';
import { activeDestination } from '@/libs/DashboardNavigation';
import { Link, usePathname, useRouter } from '@/libs/I18nNavigation';

/**
 * Lends this client's localized navigation to the app packages it renders, so
 * an app can link and redirect without knowing which router the client runs.
 * @param props Component props.
 * @param props.publicRoutes App palettes for pages outside the dashboard.
 * @param props.children The tree that may navigate.
 * @returns The children, with this client's navigation available to them.
 */
export const ShellNavigation = (props: {
  publicRoutes: readonly { path: string; palette?: AppPalette }[];
  children: React.ReactNode;
}) => {
  const pathname = usePathname();
  const router = useRouter();
  const app = activeDestination(props.publicRoutes, pathname);

  return (
    <NavigationProvider navigation={{ Link, pathname, router }}>
      <Surface data-palette={app?.palette} className={app ? 'min-h-dvh' : 'contents'}>
        {props.children}
      </Surface>
    </NavigationProvider>
  );
};

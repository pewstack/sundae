import { counterApp } from '@sundae/app-counter/definition';
import { notFound } from 'next/navigation';
import { AppNavigation } from '@/components/AppNavigation';
import { canAccessPublicApp, navigationFor } from '@/libs/Apps';

export default function CounterLayout(props: { children: React.ReactNode }) {
  const menu = navigationFor({ appId: counterApp.id, canAccessApp: canAccessPublicApp });

  if (!menu) {
    notFound();
  }

  return (
    <>
      {menu.sections.length > 1 && <AppNavigation menu={menu} />}
      {props.children}
    </>
  );
}

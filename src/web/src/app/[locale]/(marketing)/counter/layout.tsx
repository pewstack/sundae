import { counterApp } from '@sundae/app-counter/definition';
import { notFound } from 'next/navigation';
import { AppNavigation } from '@/components/AppNavigation';
import { apps, isPublicApp } from '@/libs/Apps';

export default function CounterLayout(props: { children: React.ReactNode }) {
  const menu = apps.navigationFor({ appId: counterApp.id, canAccessApp: isPublicApp });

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

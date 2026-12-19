'use client';

import { useAppNavigation } from '@sundae/libs/navigation';

export function NavLink(props: { href: string; title?: string; children: React.ReactNode }) {
  const { Link, pathname } = useAppNavigation();

  return (
    <Link
      href={props.href}
      title={props.title}
      aria-current={pathname === props.href ? 'page' : undefined}
      className="view-tab"
    >
      {props.children}
    </Link>
  );
}

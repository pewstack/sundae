'use client';

import { Link, usePathname } from '@/libs/I18nNavigation';

export function NavLink(props: { href: string; title?: string; children: React.ReactNode }) {
  const pathname = usePathname();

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

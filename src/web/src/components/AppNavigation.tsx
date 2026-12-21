'use client';

import { AppIcon } from '@sundae/design-system/components/app-icon';
import { normalizeAppPath } from '@sundae/libs/registry';
import { useTranslations } from 'next-intl';
import type { navigationFor } from '@/libs/Apps';
import { Link, usePathname } from '@/libs/I18nNavigation';

type Menu = NonNullable<ReturnType<typeof navigationFor>>;

export const AppNavigation = (props: { menu: Menu }) => {
  const t = useTranslations();
  const pathname = normalizeAppPath(usePathname());

  return (
    <nav aria-label={t(props.menu.nameTransKey)} className="mb-5">
      <ul className="flex flex-wrap gap-x-5">
        {props.menu.sections.map((section) => {
          const current = pathname === section.path;
          const style = current
            ? 'border-current font-semibold text-primary'
            : 'border-transparent text-subtle-foreground hover:border-input';

          return (
            <li key={section.id}>
              <Link
                href={section.path}
                aria-current={current ? 'page' : undefined}
                className={`inline-flex items-center gap-2 border-b-2 py-2 [&>svg]:size-4 ${style}`}
              >
                {section.icon && <AppIcon name={section.icon} />}
                {t(section.labelTransKey)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
};

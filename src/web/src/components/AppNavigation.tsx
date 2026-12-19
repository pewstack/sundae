'use client';

import { normalizeAppPath } from '@sundae/libs/registry';
import { useTranslations } from 'next-intl';
import type { navigationFor } from '@/libs/Apps';
import { Link, usePathname } from '@/libs/I18nNavigation';

const accents = new Map([
  ['blue', 'text-blue-700'],
  ['emerald', 'text-emerald-700'],
  ['orange', 'text-orange-800'],
  ['pink', 'text-pink-700'],
  ['violet', 'text-violet-700'],
]);

const icons = new Map([
  ['hash', 'M10 3 6 21M18 3l-4 18M4 9h17M3 15h17'],
  ['calendar', 'M4 5h16v16H4zM4 10h16M8 3v4m8-4v4'],
  [
    'users',
    'M15 20a6 6 0 0 0-12 0m9-13a3 3 0 1 1-6 0 3 3 0 1 1 6 0m4-3a3 3 0 0 1 0 6m1 4a5 5 0 0 1 4 5',
  ],
  ['music', 'M9 17V5l12-2v12M9 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0m12-2a3 3 0 1 1-6 0 3 3 0 1 1 6 0'],
]);

type Menu = NonNullable<ReturnType<typeof navigationFor>>;

export const AppNavigation = (props: { menu: Menu }) => {
  const t = useTranslations();
  const pathname = normalizeAppPath(usePathname());
  const accent = accents.get(props.menu.accent ?? '') ?? 'text-gray-900';

  return (
    <nav aria-label={t(props.menu.nameTransKey)} className="mb-5">
      <ul className="flex flex-wrap gap-x-5">
        {props.menu.sections.map((section) => {
          const current = pathname === section.path;
          const icon = icons.get(section.icon ?? '');
          const style = current
            ? `border-current font-semibold ${accent}`
            : 'border-transparent text-gray-700 hover:border-gray-400';

          return (
            <li key={section.id}>
              <Link
                href={section.path}
                aria-current={current ? 'page' : undefined}
                className={`inline-flex items-center gap-2 border-b-2 py-2 ${style}`}
              >
                {icon && (
                  <svg
                    aria-hidden="true"
                    className="size-4"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                  >
                    <path d={icon} />
                  </svg>
                )}
                {t(section.labelTransKey)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
};

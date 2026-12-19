'use client';

import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { useLocale, useTranslations } from 'next-intl';
import type { ChangeEventHandler } from 'react';
import { usePathname, useRouter } from '@/libs/I18nNavigation';
import { routing } from '@/libs/I18nRouting';

export const LocaleSwitcher = () => {
  const t = useTranslations('LocaleSwitcher');
  const router = useRouter();
  const pathname = usePathname();
  const locale = useLocale();

  const handleChange: ChangeEventHandler<HTMLSelectElement> = (event) => {
    const newLocale = event.target.value;

    if (newLocale === locale) {
      return;
    }

    const { search } = window.location;
    router.push(`${pathname}${search}`, { locale: newLocale, scroll: false });
  };

  return (
    <NativeSelect
      value={locale}
      onChange={handleChange}
      className="border-transparent bg-transparent pr-8 pl-1 text-label text-subtle-foreground hover:bg-accent sm:text-label"
      aria-label={t('change_language')}
    >
      {routing.locales.map((elt) => (
        <NativeSelectOption key={elt} value={elt}>
          {elt.toUpperCase()}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
};

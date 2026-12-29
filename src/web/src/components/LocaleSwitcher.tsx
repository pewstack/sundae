'use client';

import { Select, SelectOption } from '@sundae/design-system/components/select';
import { useLocale, useTranslations } from 'next-intl';
import { requestNavigation } from '@/libs/GuardedNavigation';
import { usePathname, useRouter } from '@/libs/I18nNavigation';
import { routing } from '@/libs/I18nRouting';

export const LocaleSwitcher = () => {
  const t = useTranslations('LocaleSwitcher');
  const router = useRouter();
  const pathname = usePathname();
  const locale = useLocale();

  const handleChange = (newLocale: string) => {
    if (newLocale === locale) {
      return;
    }

    const { search } = window.location;
    requestNavigation(() => {
      router.push(`${pathname}${search}`, { locale: newLocale, scroll: false });
    });
  };

  return (
    <Select
      value={locale}
      onValueChange={handleChange}
      className="w-auto shrink-0 border-transparent bg-transparent px-2 text-label text-subtle-foreground hover:bg-accent sm:text-label"
      aria-label={t('change_language')}
    >
      {routing.locales.map((elt) => (
        <SelectOption key={elt} value={elt}>
          {elt.toUpperCase()}
        </SelectOption>
      ))}
    </Select>
  );
};

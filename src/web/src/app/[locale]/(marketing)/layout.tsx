import { counterApp } from '@sundae/app-counter/definition';
import { getTranslations } from 'next-intl/server';
import { LocaleSwitcher } from '@/components/LocaleSwitcher';
import { NavLink } from '@/components/NavLink';
import { apps } from '@/libs/Apps';
import { Link } from '@/libs/I18nNavigation';
import { BaseTemplate } from '@/templates/BaseTemplate';

export default async function Layout(props: { children: React.ReactNode }) {
  const t = await getTranslations('RootLayout');

  return (
    <BaseTemplate
      leftNav={
        <>
          <li>
            <NavLink href="/">{t('home_link')}</NavLink>
          </li>
          <li>
            <NavLink href="/about">{t('about_link')}</NavLink>
          </li>
          {apps.isEnabled(counterApp.id) && (
            <li>
              <NavLink href={counterApp.path}>{t('counter_link')}</NavLink>
            </li>
          )}
          <li>
            <NavLink href="/portfolio">{t('portfolio_link')}</NavLink>
          </li>
        </>
      }
      rightNav={
        <>
          <li>
            <Link
              href="/sign-in/"
              className="inline-flex min-h-11 min-w-11 items-center hover:text-primary"
            >
              {t('sign_in_link')}
            </Link>
          </li>

          <li>
            <Link
              href="/sign-up/"
              className="inline-flex min-h-11 min-w-11 items-center hover:text-primary"
            >
              {t('sign_up_link')}
            </Link>
          </li>

          <li>
            <LocaleSwitcher />
          </li>
        </>
      }
    >
      <div className="py-5 text-body-md [&_p]:mb-6">{props.children}</div>
    </BaseTemplate>
  );
}

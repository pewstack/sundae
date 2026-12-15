import { counterApp } from '@sundae/app-counter/definition';
import { getTranslations } from 'next-intl/server';
import { LocaleSwitcher } from '@/components/LocaleSwitcher';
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
            <Link href="/" className="border-none text-gray-700 hover:text-gray-900">
              {t('home_link')}
            </Link>
          </li>
          <li>
            <Link href="/about/" className="border-none text-gray-700 hover:text-gray-900">
              {t('about_link')}
            </Link>
          </li>
          {apps.isEnabled(counterApp.id) && (
            <li>
              <Link
                href={`${counterApp.path}/`}
                className="border-none text-gray-700 hover:text-gray-900"
              >
                {t('counter_link')}
              </Link>
            </li>
          )}
          <li>
            <Link href="/portfolio/" className="border-none text-gray-700 hover:text-gray-900">
              {t('portfolio_link')}
            </Link>
          </li>
        </>
      }
      rightNav={
        <>
          <li>
            <Link href="/sign-in/" className="border-none text-gray-700 hover:text-gray-900">
              {t('sign_in_link')}
            </Link>
          </li>

          <li>
            <Link href="/sign-up/" className="border-none text-gray-700 hover:text-gray-900">
              {t('sign_up_link')}
            </Link>
          </li>

          <li>
            <LocaleSwitcher />
          </li>
        </>
      }
    >
      <div className="py-5 text-xl [&_p]:my-6">{props.children}</div>
    </BaseTemplate>
  );
}

import { getTranslations } from 'next-intl/server';
import { LocaleSwitcher } from '@/components/LocaleSwitcher';
import { publicAppLinks } from '@/libs/Apps';
import { Link } from '@/libs/I18nNavigation';
import { BaseTemplate } from '@/templates/BaseTemplate';

export default async function Layout(props: { children: React.ReactNode }) {
  const t = await getTranslations();

  return (
    <BaseTemplate
      leftNav={
        <>
          <li>
            <Link href="/" className="border-none text-gray-700 hover:text-gray-900">
              {t('RootLayout.home_link')}
            </Link>
          </li>
          <li>
            <Link href="/about/" className="border-none text-gray-700 hover:text-gray-900">
              {t('RootLayout.about_link')}
            </Link>
          </li>
          {publicAppLinks.map((app) => (
            <li key={app.id}>
              <Link
                href={`${app.home.path}/`}
                title={t(app.descriptionKey)}
                className="border-none text-gray-700 hover:text-gray-900"
              >
                {t(app.nameKey)}
              </Link>
            </li>
          ))}
          <li>
            <Link href="/portfolio/" className="border-none text-gray-700 hover:text-gray-900">
              {t('RootLayout.portfolio_link')}
            </Link>
          </li>
        </>
      }
      rightNav={
        <>
          <li>
            <Link href="/sign-in/" className="border-none text-gray-700 hover:text-gray-900">
              {t('RootLayout.sign_in_link')}
            </Link>
          </li>

          <li>
            <Link href="/sign-up/" className="border-none text-gray-700 hover:text-gray-900">
              {t('RootLayout.sign_up_link')}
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

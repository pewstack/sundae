import { sundaeConfig } from '@sundae/config';
import { NavLink } from '@sundae/design-system/navigation';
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
            <NavLink href="/about">{t('RootLayout.about_link')}</NavLink>
          </li>
          {publicAppLinks.map((app) => (
            <li key={app.id}>
              <NavLink href={app.path} title={t(app.descriptionTransKey)}>
                {t(app.nameTransKey)}
              </NavLink>
            </li>
          ))}
          <li>
            <NavLink href="/portfolio">{t('RootLayout.portfolio_link')}</NavLink>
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
              {t('RootLayout.sign_in_link')}
            </Link>
          </li>

          {sundaeConfig.settings.allowSignup && (
            <li>
              <Link
                href="/sign-up/"
                className="inline-flex min-h-11 min-w-11 items-center hover:text-primary"
              >
                {t('RootLayout.sign_up_link')}
              </Link>
            </li>
          )}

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

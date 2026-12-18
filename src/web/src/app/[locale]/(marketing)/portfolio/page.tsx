import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import Image from 'next/image';
import { Link } from '@/libs/I18nNavigation';
import sentryLogo from '@/public/assets/images/sentry-dark.png';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Portfolio');

  return {
    title: t('meta_title'),
    description: t('meta_description'),
  };
}

export default async function PortfolioPage(props: { params: Promise<{ locale: string }> }) {
  const { locale } = await props.params;
  // oxlint-disable-next-line typescript/no-deprecated -- Keep the shared locale page contract.
  setRequestLocale(locale);
  const t = await getTranslations('Portfolio');

  return (
    <>
      <h1 className="mb-2 text-heading-1 text-heading">{t('meta_title')}</h1>
      <p>{t('presentation')}</p>

      <div className="grid grid-cols-1 justify-items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <Link
            className="inline-link inline-flex items-center pointer-coarse:min-h-11"
            key={i}
            href={`/portfolio/${i}`}
          >
            {t('portfolio_name', { name: i })}
          </Link>
        ))}
      </div>

      <div className="mt-5 text-center text-body-sm">
        {`${t('error_reporting_powered_by')} `}
        <a
          className="inline-link"
          href="https://sentry.io/for/nextjs/?utm_source=github&utm_medium=paid-community&utm_campaign=general-fy25q1-nextjs&utm_content=github-banner-nextjsboilerplate-logo"
        >
          Sentry
        </a>
      </div>

      <a href="https://sentry.io/for/nextjs/?utm_source=github&utm_medium=paid-community&utm_campaign=general-fy25q1-nextjs&utm_content=github-banner-nextjsboilerplate-logo">
        <Image className="mx-auto mt-2" src={sentryLogo} alt="Sentry" width={130} />
      </a>
    </>
  );
}

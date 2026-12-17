import { sundaeConfig } from '@sundae/config';
import { useTranslations } from 'next-intl';
import { Wordmark } from '@/components/Wordmark';

const currentYear = new Date().getFullYear();

export const BaseTemplate = (props: {
  leftNav: React.ReactNode;
  rightNav?: React.ReactNode;
  children: React.ReactNode;
}) => {
  const t = useTranslations('BaseTemplate');

  return (
    <div className="mx-auto max-w-[1080px] px-[clamp(16px,3.8vw,40px)]">
      <header>
        <div className="flex min-h-[61px] flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-border py-2 sm:min-h-[clamp(63px,8.5vw,81px)] sm:py-3">
          <div className="flex min-w-0">
            <Wordmark />
          </div>
          {props.rightNav && (
            <ul className="flex flex-wrap items-center gap-x-3 gap-y-2 text-button-sm text-subtle-foreground sm:gap-x-6 sm:text-label">
              {props.rightNav}
            </ul>
          )}
        </div>
        <nav aria-label={t('main_navigation_label')}>
          <ul className="view-tabs">{props.leftNav}</ul>
        </nav>
      </header>

      <main>{props.children}</main>

      <footer className="border-t border-border py-8 text-center text-sm">
        {t.rich('footer_text', {
          year: currentYear,
          name: sundaeConfig.name,
          author: () => (
            <a
              href="https://nextjs-boilerplate.com"
              className="text-primary hover:border-b-2 hover:border-primary"
            >
              Next.js Boilerplate
            </a>
          ),
        })}

        {/*
         * PLEASE READ THIS SECTION
         * I'm an indie maker with limited resources and funds, I'll really appreciate if you could have a link to my website.
         * The link doesn't need to appear on every pages, one link on one page is enough.
         * For example, in the `About` page. Thank you for your support, it'll mean a lot to me.
         */}
      </footer>
    </div>
  );
};

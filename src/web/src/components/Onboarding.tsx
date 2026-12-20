import { churchesApp } from '@sundae/app-churches/definition';
import { organizationsApp } from '@sundae/app-organizations/definition';
import { SignOutButton } from '@sundae/app-users/ui/web';
import { sundaeConfig } from '@sundae/config';
import { buttonVariants } from '@sundae/design-system/components/button';
import { Surface } from '@sundae/design-system/components/surface';
import { WorkspaceIllustration } from '@sundae/design-system/components/workspace';
import { cn } from '@sundae/design-system/lib/utils';
import hillside from '@sundae/first-light/hillside.svg';
import { ArrowRightIcon, CheckIcon, MailIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link } from '@/libs/I18nNavigation';
import { LocaleSwitcher } from './LocaleSwitcher';
import { OnboardingForm } from './OnboardingForm';
import { Wordmark } from './Wordmark';

function SetupProgress(props: { step: number }) {
  const t = useTranslations('OnboardingPage');
  return (
    <div className="hidden flex-col justify-between gap-8 bg-accent md:flex">
      <div className="px-8 pt-12 lg:px-10">
        <p className="text-heading-1 wrap-anywhere text-heading">
          {t('welcome', { name: sundaeConfig.name })}
        </p>
        <ol className="mt-8 grid gap-5">
          {[t('organization_step'), t('church_step')].map((label, index) => {
            const step = index + 1;
            return (
              <li
                key={label}
                aria-current={step === props.step ? 'step' : undefined}
                className={cn(
                  'flex items-center gap-3 text-body-md text-subtle-foreground',
                  step === props.step && 'font-semibold text-heading',
                )}
              >
                <span
                  className={cn(
                    'grid size-8 shrink-0 place-items-center rounded-full border border-primary/30 text-label text-primary',
                    step <= props.step && 'bg-primary text-primary-foreground',
                  )}
                >
                  {step < props.step ? <CheckIcon aria-hidden="true" className="size-4" /> : step}
                </span>
                {label}
              </li>
            );
          })}
        </ol>
      </div>
      <WorkspaceIllustration src={hillside.src} />
    </div>
  );
}

export function Onboarding(props: {
  organization?: { id: string; name: string; slug: string };
  invitations?: { id: string; organizationName: string }[];
}) {
  const t = useTranslations('OnboardingPage');
  const dashboard = useTranslations('DashboardLayout');
  const step = props.organization ? 2 : 1;
  const app = props.organization ? churchesApp : organizationsApp;

  return (
    <Surface data-palette={app.appearance.palette}>
      <div className="mx-auto flex min-h-dvh max-w-6xl flex-col px-4 sm:px-8">
        <header className="flex items-center justify-between gap-2 py-4 sm:py-6">
          <Wordmark />
          <div className="flex shrink-0 items-center gap-1">
            <LocaleSwitcher />
            <SignOutButton className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
              {dashboard('sign_out')}
            </SignOutButton>
          </div>
        </header>
        <main className="mx-auto my-auto grid w-full max-w-lg grid-cols-1 pb-8 md:max-w-4xl md:pt-2 lg:max-w-5xl">
          <div className="grid grid-cols-1 overflow-hidden rounded-lg border border-border bg-card md:grid-cols-[2fr_3fr]">
            <SetupProgress step={step} />
            <div className="grid min-w-0 content-center gap-6 p-5 sm:p-10 lg:px-14">
              <div className="grid gap-3" aria-live="polite">
                <p className="text-label text-primary">{t('progress', { step })}</p>
                <h1 className="text-heading-2 text-heading">
                  {props.organization ? t('church_title') : t('organization_title')}
                </h1>
                <p className="text-body-md wrap-anywhere text-subtle-foreground">
                  {props.organization
                    ? t('church_description', { organization: props.organization.name })
                    : t('organization_description')}
                </p>
              </div>
              {props.invitations?.map((invitation) => (
                <Link
                  key={invitation.id}
                  href={`/accept-invitation/${invitation.id}`}
                  className="flex items-center gap-3 rounded-md bg-accent p-4 text-label wrap-anywhere text-primary hover:underline"
                >
                  <MailIcon className="size-5 shrink-0" aria-hidden="true" />
                  {dashboard('invitation', { organization: invitation.organizationName })}
                  <ArrowRightIcon className="ml-auto size-4 shrink-0" aria-hidden="true" />
                </Link>
              ))}
              <OnboardingForm key={step} organization={props.organization} />
              {!props.organization && !props.invitations?.length && (
                <div className="flex gap-3 border-t border-border pt-5 text-body-sm text-subtle-foreground">
                  <MailIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
                  <div className="grid gap-1">
                    <p className="text-label text-heading">{t('join_title')}</p>
                    <p>{t('join_description')}</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </main>
      </div>
    </Surface>
  );
}

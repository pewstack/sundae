'use client';

import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
import { Status } from '@sundae/design-system/components/status';
import { WorkspacePageHeader } from '@sundae/design-system/components/workspace';
import { useState, useTransition } from 'react';
import { useLocale, useTranslations } from 'use-intl';
import { useUsersAuth } from '../AuthActions';
import { UserAvatar } from './UserAvatar';

function VerifyEmail(props: { email: string }) {
  const t = useTranslations('UserProfile');
  const locale = useLocale();
  const auth = useUsersAuth();
  const [pending, startTransition] = useTransition();
  const [sent, setSent] = useState<boolean>();

  function send() {
    startTransition(async () => {
      const accepted = await auth
        .sendVerificationEmail({ email: props.email, locale })
        .catch(() => false);
      setSent(accepted);
    });
  }

  if (sent) {
    return <Alert variant="success">{t('verification_sent')}</Alert>;
  }
  return (
    <>
      <Button variant="outline" size="sm" loading={pending} onClick={send}>
        {t('verify_email')}
      </Button>
      {sent === false && !pending && (
        <Alert variant="destructive">{t('verification_failed')}</Alert>
      )}
    </>
  );
}

export const UserProfile = (props: {
  user: { name: string; email: string; emailVerified: boolean; image?: string | null };
  emailConfigured: boolean;
}) => {
  const t = useTranslations('UserProfile');

  return (
    <div className="mb-4 flex flex-wrap items-center gap-3">
      <WorkspacePageHeader className="basis-full" heading={t('heading')} />
      <UserAvatar user={props.user} className="size-16 [&>span]:text-heading-2" />
      <dl className="grid min-w-0 flex-1 basis-48 grid-cols-[auto_1fr] gap-x-4 gap-y-1 wrap-anywhere">
        <dt className="text-subtle-foreground">{t('name_label')}</dt>
        <dd>{props.user.name}</dd>
        <dt className="text-subtle-foreground">{t('email_label')}</dt>
        <dd data-private="">{props.user.email}</dd>
      </dl>
      {props.emailConfigured &&
        (props.user.emailVerified ? (
          <Status variant="success">{t('email_verified')}</Status>
        ) : (
          <VerifyEmail key={props.user.email} email={props.user.email} />
        ))}
    </div>
  );
};

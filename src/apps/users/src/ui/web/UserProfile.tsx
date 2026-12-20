'use client';

import { WorkspacePageHeader } from '@sundae/design-system/components/workspace';
import { useTranslations } from 'use-intl';
import { UserAvatar } from './UserAvatar';

export const UserProfile = (props: {
  user: { name: string; email: string; image?: string | null };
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
        <dd>{props.user.email}</dd>
      </dl>
    </div>
  );
};

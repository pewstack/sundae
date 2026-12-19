import { getTranslations } from 'next-intl/server';
import { UserAvatar } from './UserAvatar';

export const UserProfile = async (props: {
  user: { name: string; email: string; image?: string | null };
}) => {
  const t = await getTranslations('UserProfile');

  return (
    <div className="my-8 flex flex-wrap items-center gap-5">
      <h1 className="basis-full text-heading-1 text-heading">{t('heading')}</h1>
      <UserAvatar user={props.user} className="size-24 [&>span]:text-heading-2" />
      <dl className="grid min-w-0 flex-1 basis-48 grid-cols-[auto_1fr] gap-x-4 gap-y-1 wrap-anywhere">
        <dt className="text-subtle-foreground">{t('name_label')}</dt>
        <dd>{props.user.name}</dd>
        <dt className="text-subtle-foreground">{t('email_label')}</dt>
        <dd>{props.user.email}</dd>
      </dl>
    </div>
  );
};

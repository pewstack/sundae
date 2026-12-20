'use client';

import { MemberRole } from '@sundae/app-organizations/ui/web';
import { UserAvatar } from '@sundae/app-users/ui/web';
import { Button } from '@sundae/design-system/components/button';
import { Status } from '@sundae/design-system/components/status';
import { useAppNavigation } from '@sundae/libs/navigation';
import { ChevronRightIcon, ChurchIcon } from 'lucide-react';
import { useTranslations } from 'use-intl';
import type { ChurchActions, ChurchListItem } from '../../contracts';

export function ChurchList(props: {
  churches: ChurchListItem[];
  activeChurchId: string | null;
  setActiveChurch: ChurchActions['setActiveChurch'];
}) {
  const t = useTranslations('Churches');
  const { Link } = useAppNavigation();
  return (
    <ul className="divide-y divide-border">
      {props.churches.map((church) => (
        <li
          key={church.id}
          className="relative flex flex-wrap items-center gap-x-4 gap-y-2 py-4 pe-7"
        >
          <div className="flex min-w-0 flex-1 basis-52 items-center gap-3">
            <ChurchIcon
              aria-hidden="true"
              className="size-10 shrink-0 rounded-lg bg-accent p-2 text-primary"
            />
            <div className="grid min-w-0 justify-items-start gap-1">
              <Link
                href={church.path}
                className="text-heading-4 text-heading after:absolute after:inset-0 hover:text-primary"
              >
                {church.name}
              </Link>
              <MemberRole role={church.role} />
            </div>
          </div>
          {church.members && (
            <div className="flex items-center gap-2 text-caption text-subtle-foreground">
              <div className="flex -space-x-2">
                {church.members.portraits.map((user, index) => (
                  <UserAvatar key={index} className="size-8 ring-2 ring-background" user={user} />
                ))}
              </div>
              <span>{t('member_count', { count: church.members.count })}</span>
            </div>
          )}
          {church.id === props.activeChurchId ? (
            <Status variant="success">{t('active_badge')}</Status>
          ) : (
            <Button
              variant="outline"
              size="sm"
              className="relative"
              onClick={async () => {
                await props.setActiveChurch(church.id);
              }}
            >
              {t('set_active_button')}
              <span className="sr-only">{church.name}</span>
            </Button>
          )}
          <ChevronRightIcon
            aria-hidden="true"
            className="pointer-events-none absolute end-0 size-4 text-muted-foreground"
          />
        </li>
      ))}
    </ul>
  );
}

'use client';

import { MemberRole } from '@sundae/app-organizations/ui/web';
import { Button } from '@sundae/design-system/components/button';
import { Item, ItemGroup, ItemTitle } from '@sundae/design-system/components/item';
import { Status } from '@sundae/design-system/components/status';
import { WorkspacePageHeader } from '@sundae/design-system/components/workspace';
import { useTranslations } from 'use-intl';
import type { ChurchActions, ChurchSummary } from '../../contracts';

export const ChurchList = (props: {
  churches: ChurchSummary[];
  activeChurchId: string | null;
  actions: ChurchActions;
}) => {
  const t = useTranslations('Churches');

  return (
    <section>
      <WorkspacePageHeader heading={t('churches_heading')} />
      <ItemGroup className="mt-4">
        {props.churches.map((church) => (
          <Item key={church.id}>
            <ItemTitle>{church.name}</ItemTitle>
            <MemberRole role={church.role} />
            {props.activeChurchId === church.id ? (
              <Status variant="success">{t('active_badge')}</Status>
            ) : (
              <Button
                variant="outline"
                size="sm"
                onClick={async () => {
                  await props.actions.setActiveChurch(church.id);
                }}
              >
                {t('set_active_button')}
                <span className="sr-only">{church.name}</span>
              </Button>
            )}
          </Item>
        ))}
        {props.churches.length === 0 && (
          <Item className="text-subtle-foreground">{t('no_churches')}</Item>
        )}
      </ItemGroup>
    </section>
  );
};

'use client';

import { Button } from '@sundae/design-system/components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@sundae/design-system/components/dialog';
import { Empty, EmptyTitle } from '@sundae/design-system/components/empty';
import { SettingsHeading, SettingsPage } from '@sundae/design-system/components/settings-page';
import { ChurchIcon, PlusIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import type { ChurchActions, ChurchListItem } from '../../contracts';
import { ChurchCreateForm } from './ChurchCreateForm';
import { ChurchList } from './ChurchList';

export function ChurchDashboard(props: {
  churches: ChurchListItem[];
  activeChurchId: string | null;
  hasOrganization: boolean;
  canCreate: boolean;
  actions: Pick<ChurchActions, 'createChurch' | 'setActiveChurch'>;
}) {
  const t = useTranslations('Churches');
  const [open, setOpen] = useState(false);
  return (
    <SettingsPage>
      <SettingsHeading
        title={t('churches_heading')}
        actions={
          props.canCreate && (
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild>
                <Button>
                  <PlusIcon aria-hidden="true" />
                  {t('create_heading')}
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{t('create_heading')}</DialogTitle>
                  <DialogDescription>{t('create_description')}</DialogDescription>
                </DialogHeader>
                <ChurchCreateForm
                  createChurch={props.actions.createChurch}
                  onCreated={() => {
                    setOpen(false);
                  }}
                />
              </DialogContent>
            </Dialog>
          )
        }
      />
      {props.churches.length ? (
        <ChurchList
          churches={props.churches}
          activeChurchId={props.activeChurchId}
          setActiveChurch={props.actions.setActiveChurch}
        />
      ) : (
        <Empty>
          <ChurchIcon aria-hidden="true" />
          <EmptyTitle>{props.hasOrganization ? t('no_churches') : t('no_organization')}</EmptyTitle>
        </Empty>
      )}
    </SettingsPage>
  );
}

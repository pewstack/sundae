'use client';

import { useTranslations } from 'next-intl';
import type { ChurchApp } from '@/components/ChurchAppList';
import { ChurchAppList } from '@/components/ChurchAppList';
import { ChurchCreateForm } from '@/components/ChurchCreateForm';
import { ChurchList } from '@/components/ChurchList';

export const ChurchDashboard = (props: {
  churches: { id: string; name: string; role: string }[];
  activeChurchId: string | null;
  canManage: boolean;
  hasOrganization: boolean;
  apps: ChurchApp[];
}) => {
  const t = useTranslations('Churches');

  return (
    <div className="my-8 grid gap-8 wrap-anywhere">
      <ChurchList churches={props.churches} activeChurchId={props.activeChurchId} />

      {props.hasOrganization ? (
        <ChurchCreateForm />
      ) : (
        <p className="text-subtle-foreground">{t('no_organization')}</p>
      )}

      {props.activeChurchId && (
        <ChurchAppList
          churchId={props.activeChurchId}
          apps={props.apps}
          canManage={props.canManage}
        />
      )}
    </div>
  );
};

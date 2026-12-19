'use client';

import { useTranslations } from 'next-intl';
import { ChurchAppList } from './ChurchAppList';
import { ChurchCreateForm } from './ChurchCreateForm';
import { ChurchList } from './ChurchList';
import type { ChurchApp, ChurchSummary, ChurchUiActions } from './Contract';

export const ChurchDashboard = (props: {
  churches: ChurchSummary[];
  activeChurchId: string | null;
  canManage: boolean;
  hasOrganization: boolean;
  apps: ChurchApp[];
  actions: ChurchUiActions;
}) => {
  const t = useTranslations('Churches');

  return (
    <div className="my-8 grid gap-8 wrap-anywhere">
      <ChurchList
        churches={props.churches}
        activeChurchId={props.activeChurchId}
        actions={props.actions}
      />

      {props.hasOrganization ? (
        <ChurchCreateForm actions={props.actions} />
      ) : (
        <p className="text-subtle-foreground">{t('no_organization')}</p>
      )}

      {props.activeChurchId && (
        <ChurchAppList
          churchId={props.activeChurchId}
          apps={props.apps}
          canManage={props.canManage}
          actions={props.actions}
        />
      )}
    </div>
  );
};

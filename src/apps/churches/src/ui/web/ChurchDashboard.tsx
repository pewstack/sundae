'use client';

import { RoleEditor } from '@sundae/app-organizations/ui/web';
import { useTranslations } from 'use-intl';
import type {
  ChurchActions,
  ChurchApp,
  ChurchSummary,
  RoleActions,
  RoleResource,
  RoleSummary,
} from '../../contracts';
import { ChurchAppList } from './ChurchAppList';
import { ChurchCreateForm } from './ChurchCreateForm';
import { ChurchList } from './ChurchList';

export const ChurchDashboard = (props: {
  churches: ChurchSummary[];
  activeChurchId: string | null;
  canManage: boolean;
  canManageRoles: boolean;
  hasOrganization: boolean;
  canCreate: boolean;
  apps: ChurchApp[];
  roles: RoleSummary[];
  resources: readonly RoleResource[];
  actions: ChurchActions;
  roleActions: RoleActions;
}) => {
  const t = useTranslations('Churches');

  return (
    <div className="mb-8 grid gap-8 wrap-anywhere">
      <ChurchList
        churches={props.churches}
        activeChurchId={props.activeChurchId}
        actions={props.actions}
      />

      {props.hasOrganization ? (
        props.canCreate && <ChurchCreateForm actions={props.actions} />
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

      {props.activeChurchId && props.canManageRoles && (
        <RoleEditor roles={props.roles} resources={props.resources} actions={props.roleActions} />
      )}
    </div>
  );
};

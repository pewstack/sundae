'use client';

import { MemberRole, RoleEditor } from '@sundae/app-organizations/ui/web';
import { Button } from '@sundae/design-system/components/button';
import { SettingsHeading, SettingsPage } from '@sundae/design-system/components/settings-page';
import { useAppNavigation } from '@sundae/libs/navigation';
import { ArrowLeftIcon } from 'lucide-react';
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
import { ChurchTimezone } from './ChurchTimezone';

export function ChurchDetails(props: {
  listPath: string;
  church: ChurchSummary & { timezone: string };
  setChurchTimezone?: ChurchActions['setChurchTimezone'];
  apps: ChurchApp[];
  setChurchApp?: ChurchActions['setChurchApp'];
  roles: RoleSummary[];
  resources: readonly RoleResource[];
  roleActions?: RoleActions;
}) {
  const t = useTranslations('Churches');
  const handleSaveTimezone = props.setChurchTimezone;
  const { Link } = useAppNavigation();
  return (
    <SettingsPage>
      <Button asChild variant="link" className="justify-self-start px-0">
        <Link href={props.listPath}>
          <ArrowLeftIcon aria-hidden="true" />
          {t('back_to_churches')}
        </Link>
      </Button>
      <SettingsHeading
        title={props.church.name}
        actions={
          <MemberRole
            role={props.church.role}
            hint={props.church.inherited ? t('role_inherited_hint') : undefined}
          />
        }
      />
      {handleSaveTimezone && (
        <ChurchTimezone
          key={props.church.timezone}
          timezone={props.church.timezone}
          onSave={handleSaveTimezone}
        />
      )}
      <ChurchAppList
        churchId={props.church.id}
        apps={props.apps}
        setChurchApp={props.setChurchApp}
      />
      {props.roleActions && (
        <div className="border-t border-border pt-3">
          <RoleEditor roles={props.roles} resources={props.resources} actions={props.roleActions} />
        </div>
      )}
    </SettingsPage>
  );
}

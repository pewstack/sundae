import { Button } from '@sundae/design-system/components/button';
import { Empty } from '@sundae/design-system/components/empty';
import { PencilIcon, CalendarPlusIcon, PlusIcon } from 'lucide-react';
import { useTranslations } from 'use-intl';
import type { PlannerActions, PlannerSnapshot, ServiceType } from '../../contracts';
import { Attachments } from './Attachments';
import { ChangeDialog } from './ChangeDialog';
import type { Library } from './MediaLibrary';

export function TypeEditor(props: {
  timezone: string;
  type?: ServiceType;
  onSave: PlannerActions['change'];
}) {
  const t = useTranslations('Planner');
  const { type } = props;
  return (
    <ChangeDialog
      title={t(type ? 'edit_type' : 'new_type')}
      hint={t('type_hint')}
      submit={t('save_type')}
      create={() => ({
        type: 'serviceType',
        serviceType: type ?? {
          id: crypto.randomUUID(),
          name: '',
          venue: '',
          timezone: props.timezone,
          time: '10:00',
          version: 0,
        },
      })}
      onSave={props.onSave}
    >
      {type ? (
        <Button variant="outline" aria-label={t('edit_named_type', { name: type.name })}>
          <PencilIcon aria-hidden="true" />
          {t('edit')}
        </Button>
      ) : (
        <Button>
          <PlusIcon aria-hidden="true" />
          {t('new_type')}
        </Button>
      )}
    </ChangeDialog>
  );
}

export function ServiceTypes(props: {
  library?: Library;
  recurring?: PlannerSnapshot['recurring'];
  types: ServiceType[];
  canEdit: boolean;
  onSave: PlannerActions['change'];
}) {
  const t = useTranslations('Planner');
  if (!props.types.length) {
    return (
      <Empty className="mx-auto max-w-sm py-12">
        <CalendarPlusIcon aria-hidden="true" />
        <h2 className="text-heading-3 text-heading">{t('no_types')}</h2>
        {props.canEdit && <p>{t('first_type')}</p>}
      </Empty>
    );
  }
  return (
    <ul className="@container max-w-3xl divide-y divide-border">
      {props.types.map((type) => (
        <li key={type.id} className="flex flex-wrap items-center gap-3 py-3">
          <div className="min-w-0 basis-full wrap-anywhere @2xl:flex-1">
            <h2 className="text-heading-4">{type.name}</h2>
            <p className="text-body-sm text-subtle-foreground">
              <time data-numeric>{type.time}</time> · {type.timezone.replaceAll('_', ' ')}
              {type.venue && ` · ${type.venue}`}
            </p>
          </div>
          {props.canEdit && props.library && (
            <Attachments
              showAudience
              files={props.recurring?.[type.id]?.files}
              actions={props.library}
              choices={props.recurring?.[type.id]?.choices}
              target={{ type: 'service', id: type.id, version: type.version }}
            />
          )}
          {props.canEdit && (
            <TypeEditor type={type} timezone={type.timezone} onSave={props.onSave} />
          )}
        </li>
      ))}
    </ul>
  );
}

import { Button } from '@sundae/design-system/components/button';
import { Empty } from '@sundae/design-system/components/empty';
import { CalendarPlusIcon, ClipboardListIcon } from 'lucide-react';
import { useTranslations } from 'use-intl';
import type { PlannerActions, ServiceType, TemplateSummary } from '../../contracts';
import type { PlannerRights } from '../../permissions';
import { localDate } from '../../Schedule';
import { ChangeDialog } from './ChangeDialog';

export function Templates(props: {
  templates: TemplateSummary[];
  rights: PlannerRights;
  types: ServiceType[];
  onSave: PlannerActions['change'];
}) {
  const t = useTranslations('Planner');
  if (!props.templates.length) {
    return (
      <Empty className="mx-auto max-w-sm py-12">
        <ClipboardListIcon aria-hidden="true" />
        <h2 className="text-heading-3 text-heading">{t('no_templates')}</h2>
        {props.rights.canSaveTemplates && <p>{t('first_template')}</p>}
      </Empty>
    );
  }
  const types = new Map(props.types.map((type) => [type.id, type.name]));
  return (
    <ul className="max-w-3xl divide-y divide-border">
      {props.templates.map((template) => (
        <li key={template.id} className="flex flex-wrap items-center gap-3 py-3">
          <div className="grid min-w-0 flex-auto gap-0.5 wrap-anywhere">
            <h2 className="text-heading-4">{template.name}</h2>
            <p className="text-body-sm text-subtle-foreground">
              {[
                types.get(template.serviceTypeId),
                template.venue,
                t('item_count', { count: template.count }),
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
            <p className="text-caption text-subtle-foreground">
              <span className="font-semibold text-primary" data-numeric>
                {template.services.join(' · ')}
              </span>
              {' · '}
              {template.timezone.replaceAll('_', ' ')}
            </p>
          </div>
          {props.rights.canCreate && (
            <ChangeDialog
              title={t('use_template')}
              hint={t('use_template_hint', { name: template.name })}
              submit={t('save_plan')}
              create={() => ({
                type: 'useTemplate',
                id: template.id,
                newId: crypto.randomUUID(),
                date: localDate(template.timezone),
              })}
              onSave={props.onSave}
            >
              <Button
                variant="outline"
                aria-label={t('use_named_template', { name: template.name })}
              >
                <CalendarPlusIcon aria-hidden="true" />
                {t('use_template')}
              </Button>
            </ChangeDialog>
          )}
        </li>
      ))}
    </ul>
  );
}

import { Button } from '@sundae/design-system/components/button';
import { Empty } from '@sundae/design-system/components/empty';
import { CalendarPlusIcon, ClipboardListIcon } from 'lucide-react';
import { useTranslations } from 'use-intl';
import type { ServiceType, TemplateSummary } from '../../contracts';
import type { PlannerRights } from '../../permissions';
import { localDate } from '../../Schedule';
import { useNewPlan } from './NewPlan';

export function Templates(props: {
  templates: TemplateSummary[];
  rights: PlannerRights;
  types: ServiceType[];
}) {
  const t = useTranslations('Planner');
  const start = useNewPlan();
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
            <Button
              id={`template-${template.id}`}
              onClick={(event) =>
                start?.({
                  trigger: event.currentTarget.id,
                  serviceTypeId: template.serviceTypeId,
                  source: { kind: 'template', id: template.id },
                  day: localDate(template.timezone),
                })
              }
              variant="outline"
              aria-label={t('use_named_template', { name: template.name })}
            >
              <CalendarPlusIcon aria-hidden="true" />
              {t('use_template')}
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}

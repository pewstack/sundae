import { Label } from '@sundae/design-system/components/label';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { RadioGroup, RadioGroupItem } from '@sundae/design-system/components/radio-group';
import { cn } from '@sundae/design-system/lib/utils';
import { CalendarDaysIcon, FileIcon, LayersIcon } from 'lucide-react';
import { useFormatter, useTranslations } from 'use-intl';
import type { DraftOptions, DraftSource } from '../../contracts';

export function DraftSources(props: {
  options: DraftOptions;
  service: string;
  onSelect: (source: DraftSource) => void;
}) {
  const t = useTranslations('Planner');
  const format = useFormatter();
  const { source, plans, templates } = props.options;
  const choices = [
    {
      kind: 'previous',
      label: t('from_previous'),
      icon: CalendarDaysIcon,
      choices: plans,
    },
    {
      kind: 'template',
      label: t('from_template'),
      icon: LayersIcon,
      choices: templates,
    },
    {
      kind: 'blank',
      label: t('blank_plan'),
      icon: FileIcon,
      choices: undefined,
    },
  ] as const;
  function select(kind: string, id?: string) {
    if (kind === 'previous') {
      const row = plans.find((plan) => !id || plan.id === id);
      if (row) {
        props.onSelect({ kind, id: row.id, version: row.version });
      }
    } else if (kind === 'template') {
      const row = templates.find((template) => !id || template.id === id);
      if (row) {
        props.onSelect({ kind, id: row.id });
      }
    } else {
      props.onSelect({ kind: 'blank' });
    }
  }
  return (
    <section className="grid min-w-0 gap-3">
      <h2 className="text-heading-2 text-heading" id="start-from">
        {t('start_from')}
      </h2>
      <RadioGroup
        className="min-w-0 gap-0 border-b border-border pb-1"
        aria-labelledby="start-from"
        value={source.kind}
        onValueChange={(kind) => {
          select(kind);
        }}
      >
        {choices.map(({ kind, label, icon: Icon, choices: rows }) => {
          const selected = source.kind === kind;
          const empty = rows?.length === 0;
          return (
            <div
              key={kind}
              className={cn(
                'grid min-w-0 gap-1 px-3',
                selected ? 'rounded-lg bg-accent' : 'border-border not-first:border-t',
              )}
            >
              <Label
                className={cn(
                  'min-h-11 cursor-pointer gap-3 text-heading-4',
                  empty && 'cursor-default text-subtle-foreground',
                )}
              >
                <RadioGroupItem value={kind} disabled={empty} />
                <Icon className="size-5 shrink-0" aria-hidden="true" />
                {label}
              </Label>
              {selected && rows && !empty && source.kind !== 'blank' && (
                <div className="min-w-0 pb-3 @sm:ps-15">
                  <NativeSelect
                    aria-label={kind === 'template' ? t('templates') : t('source_plan')}
                    value={source.id}
                    onChange={(event) => {
                      select(kind, event.target.value);
                    }}
                  >
                    {!rows.some((row) => row.id === source.id) && (
                      <NativeSelectOption value={source.id} disabled>
                        {t('unavailable')}
                      </NativeSelectOption>
                    )}
                    {rows.map((row) => (
                      <NativeSelectOption key={row.id} value={row.id}>
                        {'name' in row
                          ? row.name
                          : [
                              row.title || props.service,
                              format.dateTime(new Date(row.date), {
                                month: 'short',
                                day: 'numeric',
                                year: 'numeric',
                                timeZone: 'UTC',
                              }),
                            ].join(' · ')}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </div>
              )}
            </div>
          );
        })}
      </RadioGroup>
      {!plans.length && !templates.length && (
        <p className="text-subtle-foreground">{t('first_plan')}</p>
      )}
    </section>
  );
}

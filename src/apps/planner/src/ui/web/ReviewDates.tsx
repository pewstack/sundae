import { Badge } from '@sundae/design-system/components/badge';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { useFormatter, useTranslations } from 'use-intl';
import type { Batch, BatchReview, Overview, Recurrence } from '../../contracts';
import { dateAtOffset, slotClock } from '../../Schedule';
import { positionGroup } from '../../Volunteers';
import { WarningLabels } from './TeamControls';

export function RepeatFields(props: { rule: Recurrence; onRange: (rule: Recurrence) => void }) {
  const t = useTranslations('Planner');
  const { rule, onRange: update } = props;
  return (
    <div className="grid gap-3 @sm:grid-cols-2">
      <Field label={t('interval')}>
        <Input
          type="number"
          min={1}
          max={12}
          required
          value={rule.weeks || ''}
          onChange={(event) => {
            update({ ...rule, weeks: Number(event.target.value) });
          }}
        />
      </Field>
      <Field label={t('ends')}>
        <NativeSelect
          value={'count' in rule.end ? 'count' : 'until'}
          onChange={(event) => {
            update({
              ...rule,
              end:
                event.target.value === 'count'
                  ? { count: 4 }
                  : { until: dateAtOffset(rule.first, rule.weeks * 21) },
            });
          }}
        >
          <NativeSelectOption value="count">{t('count')}</NativeSelectOption>
          <NativeSelectOption value="until">{t('through')}</NativeSelectOption>
        </NativeSelect>
      </Field>
      {'count' in rule.end ? (
        <Field label={t('occurrences')}>
          <Input
            type="number"
            required
            min={1}
            max={52}
            value={rule.end.count || ''}
            onChange={(event) => {
              update({ ...rule, end: { count: Number(event.target.value) } });
            }}
          />
        </Field>
      ) : (
        <Field label={t('through')}>
          <Input
            type="date"
            required
            min={rule.first}
            max={dateAtOffset(rule.first, 365)}
            value={rule.end.until}
            onChange={(event) => {
              update({ ...rule, end: { until: event.target.value } });
            }}
          />
        </Field>
      )}
    </div>
  );
}

export function batchInput(rule: Recurrence, review?: BatchReview): Recurrence {
  const { lessons, ...recurrence } = rule;
  if (!review) {
    return recurrence;
  }
  return {
    ...recurrence,
    lessons: Object.fromEntries(
      Object.entries(lessons ?? {}).filter(([date]) =>
        review.dates.some((row) => row.date === date && !row.skip),
      ),
    ),
  };
}

function focusReview(element: HTMLHeadingElement | null) {
  element?.focus();
}

export function ReviewDates(props: {
  review: BatchReview;
  overview: Pick<Overview, 'types' | 'team'>;
  rule: Batch;
  disabled: boolean;
  update?: (rule: Recurrence) => void;
}) {
  const t = useTranslations('Planner');
  const format = useFormatter();
  const { dates } = props.review;
  const { rule } = props;
  const defaults = rule.type === 'repeat' ? rule.draft?.plan : undefined;
  const service = props.overview.types.find((item) => item.id === rule.serviceTypeId)?.name;
  return (
    <section className="grid min-w-0 gap-2">
      <h3 ref={focusReview} tabIndex={-1} className="text-heading-4 text-primary">
        {t('changes_count', { count: dates.filter((row) => !row.skip).length })}
      </h3>
      {rule.type === 'repeat' && (
        <p className="text-heading-4">
          {[service, rule.series, rule.season].filter(Boolean).join(' · ')}
        </p>
      )}
      {rule.type === 'rotate' && (
        <p className="text-heading-4">
          {positionGroup(rule.group) ?? t('ungrouped')} · {rule.name}
          {rule.seat && ` · ${rule.seat}`} ·{' '}
          {rule.starts?.map((slot) => slotClock(slot)).join(', ') ?? rule.time ?? t('all_services')}
        </p>
      )}
      <ul className="divide-y divide-border">
        {dates.map((row) => {
          const lesson = (rule.type === 'repeat' ? rule.lessons?.[row.date] : undefined) ?? {
            theme: defaults?.theme ?? '',
            scripture: defaults?.scripture ?? '',
          };
          const person = props.overview.team?.people.find((entry) => entry.userId === row.userId);
          return (
            <li key={row.plan?.id ?? row.date} className="grid min-w-0 gap-1 py-2">
              <div className="flex flex-wrap items-baseline gap-2">
                <time className="text-label" dateTime={row.date}>
                  {format.dateTime(new Date(row.date), {
                    timeZone: 'UTC',
                    dateStyle: 'full',
                  })}
                </time>
                {row.plan && (
                  <span>
                    {[
                      row.plan.title || service,
                      row.plan.times.join(', '),
                      row.plan.calls
                        ?.map((slot) => `${t(slot.kind)} ${slotClock(slot, row.date)}`)
                        .join(', '),
                      row.plan.timezone,
                      row.plan.venue,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                )}
                {person && <strong>{person.name || t('unnamed')}</strong>}
                {row.skip && <Badge variant="secondary">{t(row.skip)}</Badge>}
                {row.warnings && <WarningLabels warnings={row.warnings} />}
              </div>
              {rule.type === 'repeat' && !row.skip && (
                <div className="grid gap-2 @sm:grid-cols-2">
                  {(['theme', 'scripture'] as const).map((field) => (
                    <Field key={field} label={t(field)}>
                      <Input
                        value={lesson[field]}
                        disabled={props.disabled}
                        maxLength={field === 'theme' ? 200 : 500}
                        onChange={(event) => {
                          props.update?.({
                            ...rule,
                            lessons: {
                              ...rule.lessons,
                              [row.date]: {
                                ...lesson,
                                [field]: event.target.value,
                              },
                            },
                          });
                        }}
                      />
                    </Field>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

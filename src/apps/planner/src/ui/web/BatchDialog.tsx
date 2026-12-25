import { Alert } from '@sundae/design-system/components/alert';
import { Badge } from '@sundae/design-system/components/badge';
import { Button } from '@sundae/design-system/components/button';
import { Checkbox } from '@sundae/design-system/components/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@sundae/design-system/components/dialog';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { Label } from '@sundae/design-system/components/label';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { CalendarPlusIcon, UsersIcon } from 'lucide-react';
import { useState } from 'react';
import { useFormatter, useTranslations } from 'use-intl';
import type {
  Batch,
  BatchReview,
  Overview,
  OverviewActions,
  Period,
  PlannerResult,
  Recurrence,
  Rotation,
} from '../../contracts';
import { dateAtOffset, slotClock } from '../../Schedule';
import { positionGroup } from '../../Volunteers';
import { useDialogGuard } from './PlannerGuard';

type Options = {
  overview: Overview;
  mode: Batch['type'];
  onBatch: OverviewActions['batch'];
  onPeriod: (period: Period, compare: boolean) => void;
};

function initialRule(options: Options): Batch {
  const { period, types, team } = options.overview;
  const serviceTypeId = period.serviceTypeId ?? types[0]?.id ?? '';
  if (options.mode === 'rotate') {
    return {
      type: 'rotate',
      serviceTypeId,
      name: '',
      time: null,
      ...team?.roles[0],
      group: positionGroup(team?.roles[0]?.group),
      from: period.from,
      to: period.to,
      every: 1,
      users: [],
    };
  }
  return {
    type: 'repeat',
    first: period.from,
    weeks: 1,
    end: { count: 4 },
    series: '',
    season: '',
    serviceTypeId,
  };
}

function RepeatFields(props: {
  overview: Overview;
  rule: Recurrence;
  update: (rule: Recurrence) => void;
}) {
  const t = useTranslations('Planner');
  const { rule, update, overview } = props;
  const templates = overview.templates?.filter((item) => item.serviceTypeId === rule.serviceTypeId);
  return (
    <div className="grid gap-3 @sm:grid-cols-2">
      <Field label={t('service_type')}>
        <NativeSelect
          value={rule.serviceTypeId}
          onChange={(event) => {
            update({ ...rule, serviceTypeId: event.target.value, templateId: undefined });
          }}
        >
          {overview.types.map((item) => (
            <NativeSelectOption value={item.id} key={item.id}>
              {item.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
      <Field label={t('templates')}>
        <NativeSelect
          value={rule.templateId ?? ''}
          onChange={(event) => {
            update({ ...rule, templateId: event.target.value || undefined });
          }}
        >
          <NativeSelectOption value="">{t('type_defaults')}</NativeSelectOption>
          {templates?.map((item) => (
            <NativeSelectOption value={item.id} key={item.id}>
              {item.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
      <Field label={t('first_date')}>
        <Input
          type="date"
          required
          value={rule.first}
          onChange={(event) => {
            update({ ...rule, first: event.target.value });
          }}
        />
      </Field>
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
      {(['series', 'season'] as const).map((field) => (
        <Field key={field} label={t(field)}>
          <Input
            maxLength={160}
            value={rule[field]}
            onChange={(event) => {
              update({ ...rule, [field]: event.target.value });
            }}
          />
        </Field>
      ))}
    </div>
  );
}

function RotationFields(props: {
  overview: Overview;
  rule: Rotation;
  update: (rule: Rotation) => void;
}) {
  const t = useTranslations('Planner');
  const { rule, update, overview } = props;
  const { team, types } = overview;
  if (!team) {
    return null;
  }
  const index = team.roles.findIndex(
    (row) =>
      row.teamId === rule.teamId &&
      row.teamPositionId === rule.teamPositionId &&
      row.seat === rule.seat &&
      row.name === rule.name &&
      positionGroup(row.group) === positionGroup(rule.group) &&
      row.time === rule.time &&
      JSON.stringify(row.starts) === JSON.stringify(rule.starts) &&
      row.serviceTypeId === rule.serviceTypeId,
  );
  return (
    <>
      <p className="text-label text-primary">
        {rule.from} – {rule.to}
      </p>
      <Field label={t('position')}>
        <NativeSelect
          required
          value={index}
          onChange={(event) => {
            const role = team.roles[Number(event.target.value)];
            if (role) {
              update({
                type: 'rotate',
                from: rule.from,
                to: rule.to,
                every: rule.every,
                users: [],
                ...role,
                group: positionGroup(role.group),
              });
            }
          }}
        >
          {team.roles.map((row, i) => (
            <NativeSelectOption value={i} key={JSON.stringify(row)}>
              {types.find((type) => type.id === row.serviceTypeId)?.name} ·{' '}
              {positionGroup(row.group) ?? t('ungrouped')} · {row.name}
              {row.seat && ` · ${row.seat}`} ·{' '}
              {row.starts?.map((slot) => slotClock(slot)).join(', ') ??
                row.time ??
                t('all_services')}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
      <Field label={t('every_service')}>
        <Input
          type="number"
          min={1}
          max={12}
          required
          value={rule.every || ''}
          onChange={(event) => {
            update({ ...rule, every: Number(event.target.value) });
          }}
        />
      </Field>
      <fieldset className="grid gap-1">
        <legend className="text-label">{t('rotation_order')}</legend>
        {team.people
          .filter(
            (row) =>
              !rule.teamPositionId || team.eligible?.[rule.teamPositionId]?.includes(row.userId),
          )
          .map(({ userId, name }) => {
            const turn = rule.users.indexOf(userId);
            return (
              <Label key={userId} className="cursor-pointer py-1">
                <Checkbox
                  checked={turn !== -1}
                  onCheckedChange={(checked) => {
                    update({
                      ...rule,
                      users: checked
                        ? [...rule.users, userId]
                        : rule.users.filter((id) => id !== userId),
                    });
                  }}
                />
                {name || t('unnamed')}
                {turn !== -1 && <Badge variant="secondary">{turn + 1}</Badge>}
              </Label>
            );
          })}
      </fieldset>
    </>
  );
}

function focusReview(element: HTMLHeadingElement | null) {
  element?.focus();
}

function ReviewDates(props: {
  review: BatchReview;
  overview: Overview;
  rule: Batch;
  disabled: boolean;
  update: (rule: Recurrence) => void;
}) {
  const t = useTranslations('Planner');
  const format = useFormatter();
  const { dates, schedule } = props.review;
  const { rule } = props;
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
      {schedule && (
        <>
          <p>{[schedule.venue, schedule.timezone].filter(Boolean).join(' · ')}</p>
          <ul>
            {schedule.times.map((slot) => (
              <li key={slot.id}>
                {t(slot.kind)} · {slot.time}{' '}
                {slot.dayOffset !== 0 && t('days_offset', { days: slot.dayOffset })}
              </li>
            ))}
          </ul>
          {schedule.manual > 0 && (
            <Alert variant="warning">{t('manual_count', { count: schedule.manual })}</Alert>
          )}
        </>
      )}
      <ul className="divide-y divide-border">
        {dates.map((row) => {
          const lesson = (rule.type === 'repeat' ? rule.lessons?.[row.date] : undefined) ?? {
            theme: '',
            scripture: '',
          };
          const person = props.overview.team?.people.find((entry) => entry.userId === row.userId);
          return (
            <li key={row.plan?.id ?? row.date} className="grid min-w-0 gap-1 py-2">
              <div className="flex flex-wrap items-baseline gap-2">
                <time className="text-label" dateTime={row.date}>
                  {format.dateTime(new Date(row.date), { timeZone: 'UTC', dateStyle: 'full' })}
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
                {row.warnings?.unavailable && <Badge variant="warning">{t('date_conflict')}</Badge>}
                {row.warnings?.overlap && <Badge variant="warning">{t('overlap')}</Badge>}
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
                          props.update({
                            ...rule,
                            lessons: {
                              ...rule.lessons,
                              [row.date]: { ...lesson, [field]: event.target.value },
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

function canOpenBatch(props: Options) {
  return props.mode === 'repeat' || Boolean(props.overview.team?.roles.length);
}

function canSubmitBatch(rule: Batch, review?: BatchReview) {
  return review
    ? review.dates.some((row) => !row.skip)
    : rule.type === 'repeat' || rule.users.length > 0;
}

function batchInput(rule: Batch, review?: BatchReview): Batch {
  if (rule.type === 'rotate') {
    return rule;
  }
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

export function BatchDialog(props: Options) {
  const t = useTranslations('Planner');
  const [open, setOpen] = useState(false);
  const [rule, setRule] = useState(() => initialRule(props));
  const [review, setReview] = useState<BatchReview>();
  const [assigned, setAssigned] = useState(false);
  const [error, setError] = useState<Exclude<PlannerResult, 'ok'>>();
  const guard = useDialogGuard(() => {
    setOpen(false);
  });
  const busy = guard.pending;
  const repeat = props.mode === 'repeat';
  const label = t(repeat ? 'repeat_plans' : 'rotation');

  // The last matching position can roll out of the default range at midnight.
  if (!open && !canOpenBatch(props)) {
    return null;
  }

  function update(next: Batch) {
    setRule(next);
    guard.markDirty();
  }

  async function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) {
      return;
    }
    setError(undefined);
    const input = batchInput(rule, review);
    const result = await guard.submit(
      props.onBatch(input, review?.fingerprint).catch(() => 'failed' as const),
    );
    if (typeof result === 'object') {
      setReview(result);
    } else if (result === 'ok') {
      setOpen(false);
      setAssigned(rule.type === 'rotate');
      if (rule.type === 'repeat') {
        props.onPeriod(
          {
            from: rule.first,
            to: review?.dates.at(-1)?.date ?? rule.first,
            serviceTypeId: rule.serviceTypeId,
          },
          false,
        );
      }
    } else {
      setError(result);
    }
  }

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(value) => {
          if (busy) {
            return;
          }
          if (value) {
            setAssigned(false);
            setOpen(true);
            setError(undefined);
            setRule(initialRule(props));
            setReview(undefined);
          } else {
            guard.dismiss();
          }
        }}
      >
        <DialogTrigger asChild>
          <Button
            variant={repeat ? 'default' : 'outline'}
            className={
              repeat
                ? '@max-xl:min-h-11 @max-xl:flex-1 @max-xl:px-1'
                : '@max-xl:size-11 @max-xl:shrink-0 @max-xl:p-0'
            }
            aria-label={label}
            title={repeat ? undefined : label}
          >
            {repeat ? <CalendarPlusIcon aria-hidden="true" /> : <UsersIcon aria-hidden="true" />}
            {repeat ? label : <span className="@max-xl:hidden">{label}</span>}
          </Button>
        </DialogTrigger>
        {guard.confirmation}
        <DialogContent
          data-private=""
          onInteractOutside={(event) => {
            event.preventDefault();
          }}
        >
          <DialogHeader>
            <DialogTitle>{label}</DialogTitle>
            <DialogDescription>{t(repeat ? 'repeat_hint' : 'rotation_hint')}</DialogDescription>
          </DialogHeader>
          <form
            className="@container grid min-w-0 gap-3"
            data-unsaved={guard.dirty}
            onSubmit={submit}
          >
            <fieldset
              disabled={busy || Boolean(review)}
              className={review ? 'hidden' : 'grid min-w-0 gap-2'}
            >
              {rule.type === 'repeat' ? (
                <RepeatFields overview={props.overview} rule={rule} update={update} />
              ) : (
                <RotationFields overview={props.overview} rule={rule} update={update} />
              )}
            </fieldset>
            {review && (
              <ReviewDates
                review={review}
                rule={rule}
                disabled={busy}
                update={update}
                overview={props.overview}
              />
            )}
            {error && <Alert variant="destructive">{t(error)}</Alert>}
            <DialogFooter>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => {
                  if (review) {
                    setReview(undefined);
                    setError(undefined);
                  } else {
                    guard.dismiss();
                  }
                }}
              >
                {t(review ? 'edit' : 'close')}
              </Button>
              <Button type="submit" loading={busy} disabled={!canSubmitBatch(rule, review)}>
                {review ? t(repeat ? 'create_drafts' : 'apply_rotation') : t('review_dates')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      {assigned && <output className="self-center text-primary">{t('rotation_saved')}</output>}
    </>
  );
}

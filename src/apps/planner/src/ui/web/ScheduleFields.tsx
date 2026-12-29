import { Button } from '@sundae/design-system/components/button';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { PlusIcon, XIcon } from 'lucide-react';
import { useTranslations } from 'use-intl';
import type { PlanTime } from '../../contracts';
import { dateAtOffset, dayOffset, maxDayOffset, maxTimes } from '../../Schedule';
import { slotMinutes } from '../../Volunteers';

function TimeRow(props: {
  date: string;
  slot: PlanTime;
  removable: boolean;
  duplicate: boolean;
  onChange: (slot: PlanTime) => void;
  onRemove: () => void;
}) {
  const t = useTranslations('Planner');
  const { slot, date } = props;
  const service = slot.kind === 'service';
  return (
    <div className="flex min-w-0 items-start gap-2">
      <div className="grid min-w-0 flex-1 grid-cols-1 gap-3 @sm:grid-cols-2 @lg:flex @lg:flex-wrap @lg:items-start">
        <Field label={t(service ? 'start_date' : 'date')} className="@lg:w-40">
          <Input
            required
            type="date"
            id={`date-${slot.id}`}
            value={dateAtOffset(date, slot.dayOffset)}
            min={dateAtOffset(date, -maxDayOffset)}
            max={dateAtOffset(date, maxDayOffset)}
            onChange={(event) => {
              props.onChange({ ...slot, dayOffset: dayOffset(date, event.target.value) });
            }}
          />
        </Field>
        <Field
          label={t(slot.kind)}
          className="@lg:w-32"
          error={props.duplicate ? t('duplicate_time') : undefined}
        >
          <Input
            required
            type="time"
            id={`time-${slot.id}`}
            value={slot.time}
            onChange={(event) => {
              props.onChange({ ...slot, time: event.target.value });
            }}
          />
        </Field>
        <Field label={t('slot_minutes')} className="@lg:w-24">
          <Input
            type="number"
            min={1}
            max={1440}
            required
            value={slotMinutes(slot) || ''}
            onChange={(event) => {
              props.onChange({ ...slot, minutes: Number(event.target.value) });
            }}
          />
        </Field>
        <Field label={t('label')} className="flex-1">
          <Input
            name={`label-${slot.id}`}
            maxLength={100}
            value={slot.label}
            onChange={(event) => {
              props.onChange({ ...slot, label: event.target.value });
            }}
          />
        </Field>
        {!service && (
          <Field label={t('call_default')} className="w-full">
            <NativeSelect
              value={slot.optIn ? 'selected' : 'everyone'}
              onChange={(event) => {
                props.onChange({ ...slot, optIn: event.target.value === 'selected' });
              }}
            >
              <NativeSelectOption value="everyone">{t('call_everyone')}</NativeSelectOption>
              <NativeSelectOption value="selected">{t('call_selected')}</NativeSelectOption>
            </NativeSelect>
          </Field>
        )}
      </div>
      {props.removable && (
        <Button
          size="icon"
          className="mt-6"
          variant="ghost"
          aria-label={t('remove_time', { kind: t(slot.kind), time: slot.time })}
          onClick={props.onRemove}
        >
          <XIcon aria-hidden="true" />
        </Button>
      )}
    </div>
  );
}

export function ScheduleFields(props: {
  date: string;
  times: PlanTime[];
  onChange: (times: PlanTime[]) => void;
}) {
  const t = useTranslations('Planner');
  const { times } = props;
  const services = times.filter((slot) => slot.kind === 'service');
  function add(kind: PlanTime['kind']) {
    const id = crypto.randomUUID();
    props.onChange([
      ...times,
      {
        id,
        kind,
        time: '',
        dayOffset: 0,
        label: '',
        ...(kind !== 'service' && { optIn: kind === 'setup' || kind === 'teardown' }),
      },
    ]);
    // The new row precedes the add buttons in tab order.
    requestAnimationFrame(() => {
      const firstField = kind === 'service' ? 'time' : 'date';
      document.querySelector<HTMLElement>(`#${firstField}-${id}`)?.focus();
    });
  }

  return (
    <fieldset className="grid min-w-0 gap-3 border-y border-border py-3">
      <legend className="pe-2 text-heading-4">{t('schedule')}</legend>
      {!services.some((slot) => slot.dayOffset === 0) && (
        <p className="text-body-sm text-destructive" role="alert">
          {t('service_anchor')}
        </p>
      )}
      {times.map((slot) => (
        <TimeRow
          key={slot.id}
          slot={slot}
          date={props.date}
          removable={slot.kind !== 'service' || services.length > 1}
          duplicate={
            slot.kind === 'service' &&
            Boolean(slot.time) &&
            services.some(
              (item) =>
                item.id !== slot.id && item.dayOffset === slot.dayOffset && item.time === slot.time,
            )
          }
          onChange={(updated) => {
            props.onChange(times.map((item) => (item.id === slot.id ? updated : item)));
          }}
          onRemove={() => {
            props.onChange(times.filter((item) => item.id !== slot.id));
            requestAnimationFrame(() => {
              document.querySelector<HTMLElement>(`#planner-add-${slot.kind}`)?.focus();
            });
          }}
        />
      ))}
      <div className="flex flex-wrap gap-2">
        {(['service', 'rehearsal', 'arrival', 'setup', 'teardown'] as const).map((kind) => (
          <Button
            key={kind}
            id={`planner-add-${kind}`}
            variant="outline"
            disabled={times.length >= maxTimes}
            onClick={() => {
              add(kind);
            }}
          >
            <PlusIcon aria-hidden="true" />
            {t(`add_${kind}`)}
          </Button>
        ))}
      </div>
    </fieldset>
  );
}

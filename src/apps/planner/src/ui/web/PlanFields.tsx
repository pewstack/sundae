import { timezones } from '@sundae/app-churches/validations';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { Textarea } from '@sundae/design-system/components/textarea';
import { useTranslations } from 'use-intl';
import type { PlanEdit, ServiceType } from '../../contracts';
import { localDate } from '../../Schedule';
import { ScheduleFields } from './ScheduleFields';

export function newPlan(type: ServiceType): PlanEdit {
  return {
    id: crypto.randomUUID(),
    version: 0,
    serviceTypeId: type.id,
    title: '',
    theme: '',
    scripture: '',
    notes: '',
    venue: type.venue,
    date: localDate(type.timezone),
    timezone: type.timezone,
    times: [{ id: crypto.randomUUID(), kind: 'service', dayOffset: 0, time: type.time, label: '' }],
  };
}

function LocationFields(props: {
  venue: string;
  timezone: string;
  onChange: (value: { venue: string; timezone: string }) => void;
}) {
  const t = useTranslations('Planner');
  return (
    <div className="grid gap-3 @sm:grid-cols-2">
      <Field label={t('venue')}>
        <Input
          name="venue"
          maxLength={200}
          value={props.venue}
          onChange={(event) => {
            props.onChange({ venue: event.target.value, timezone: props.timezone });
          }}
        />
      </Field>
      <Field label={t('timezone')}>
        <NativeSelect
          name="timezone"
          value={props.timezone}
          onChange={(event) => {
            props.onChange({ venue: props.venue, timezone: event.target.value });
          }}
        >
          {timezones.map((zone) => (
            <NativeSelectOption key={zone} value={zone}>
              {zone.replaceAll('_', ' ')}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
    </div>
  );
}

export function TypeFields(props: {
  value: ServiceType;
  onChange: (value: ServiceType) => void;
  duplicate: boolean;
}) {
  const t = useTranslations('Planner');
  const type = props.value;
  return (
    <>
      <div className="grid gap-3 @sm:grid-cols-[1fr_8rem]">
        <Field label={t('type_name')} error={props.duplicate ? t('duplicate_type') : undefined}>
          <Input
            name="name"
            required
            pattern=".*\S.*"
            maxLength={100}
            value={type.name}
            onChange={(event) => {
              props.onChange({ ...type, name: event.target.value });
            }}
          />
        </Field>
        <Field label={t('service')}>
          <Input
            type="time"
            name="time"
            required
            value={type.time}
            onChange={(event) => {
              props.onChange({ ...type, time: event.target.value });
            }}
          />
        </Field>
      </div>
      <LocationFields
        venue={type.venue}
        timezone={type.timezone}
        onChange={(value) => {
          props.onChange({ ...type, ...value });
        }}
      />
    </>
  );
}

export function PlanFields(props: {
  types: ServiceType[];
  value: PlanEdit;
  onChange: (value: PlanEdit) => void;
}) {
  const t = useTranslations('Planner');
  const plan = props.value;
  const current = props.types.find((type) => type.id === plan.serviceTypeId);

  function selectType(id: string) {
    const next = props.types.find((type) => type.id === id);
    if (!next || plan.version || !current) {
      props.onChange({ ...plan, serviceTypeId: id });
      return;
    }
    // Apply defaults only to fields that still match the original type.
    props.onChange({
      ...plan,
      serviceTypeId: id,
      venue: plan.venue === current.venue ? next.venue : plan.venue,
      timezone: plan.timezone === current.timezone ? next.timezone : plan.timezone,
      times: plan.times.map((slot) =>
        slot.kind === 'service' && slot.dayOffset === 0 && slot.time === current.time
          ? { ...slot, time: next.time }
          : slot,
      ),
    });
  }
  return (
    <>
      <div className="grid gap-3 @sm:grid-cols-2">
        <Field label={t('service_type')}>
          <NativeSelect
            name="serviceTypeId"
            value={plan.serviceTypeId}
            onChange={(event) => {
              selectType(event.target.value);
            }}
          >
            {props.types.map((type) => (
              <NativeSelectOption key={type.id} value={type.id}>
                {type.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
        <Field label={t('service_date')}>
          <Input
            name="date"
            type="date"
            required
            value={plan.date}
            onChange={(event) => {
              props.onChange({ ...plan, date: event.target.value });
            }}
          />
        </Field>
        <Field label={t('title')}>
          <Input
            name="title"
            placeholder={current?.name}
            maxLength={160}
            value={plan.title}
            onChange={(event) => {
              props.onChange({ ...plan, title: event.target.value });
            }}
          />
        </Field>
        <Field label={t('theme')}>
          <Input
            name="theme"
            maxLength={200}
            value={plan.theme}
            onChange={(event) => {
              props.onChange({ ...plan, theme: event.target.value });
            }}
          />
        </Field>
        {(['series', 'season', 'speaker', 'worshipLeader'] as const).map((field) => (
          <Field key={field} label={t(field)}>
            <Input
              name={field}
              maxLength={160}
              value={plan[field] ?? ''}
              onChange={(event) => {
                props.onChange({ ...plan, [field]: event.target.value });
              }}
            />
          </Field>
        ))}
      </div>
      <LocationFields
        venue={plan.venue}
        timezone={plan.timezone}
        onChange={(value) => {
          props.onChange({ ...plan, ...value });
        }}
      />
      <ScheduleFields
        date={plan.date}
        times={plan.times}
        onChange={(times) => {
          props.onChange({ ...plan, times });
        }}
      />
      <Field label={t('scripture')}>
        <Input
          name="scripture"
          maxLength={500}
          value={plan.scripture}
          onChange={(event) => {
            props.onChange({ ...plan, scripture: event.target.value });
          }}
        />
      </Field>
      <Field label={t('notes')}>
        <Textarea
          name="notes"
          maxLength={10_000}
          value={plan.notes}
          onChange={(event) => {
            props.onChange({ ...plan, notes: event.target.value });
          }}
        />
      </Field>
    </>
  );
}

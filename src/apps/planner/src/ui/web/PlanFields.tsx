import { timezoneOptions } from '@sundae/app-churches/validations';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { Textarea } from '@sundae/design-system/components/textarea';
import { useTranslations } from 'use-intl';
import type { PlanEdit, PlanType } from '../../contracts';
import { ScheduleFields } from './ScheduleFields';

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
          {timezoneOptions(props.timezone).map((zone) => (
            <NativeSelectOption key={zone} value={zone}>
              {zone.replaceAll('_', ' ')}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
    </div>
  );
}

type DetailProps = {
  value: PlanEdit;
  onChange: (value: PlanEdit) => void;
};

function PlanTopics(props: DetailProps) {
  const t = useTranslations('Planner');
  const plan = props.value;
  return (
    <>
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
    </>
  );
}

function PlanSchedule(props: DetailProps) {
  const plan = props.value;
  return (
    <>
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
    </>
  );
}

function PlanNotes(props: DetailProps) {
  const t = useTranslations('Planner');
  const plan = props.value;
  return (
    <>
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

export function PlanFields(props: {
  types: PlanType[];
  value: PlanEdit;
  onChange: (value: PlanEdit) => void;
}) {
  const t = useTranslations('Planner');
  const plan = props.value;
  const current = props.types.find((type) => type.id === plan.serviceTypeId);

  return (
    <>
      <div className="grid gap-3 @sm:grid-cols-2">
        <Field label={t('service_type')}>
          <NativeSelect
            name="serviceTypeId"
            value={plan.serviceTypeId}
            onChange={(event) => {
              const type = props.types.find((item) => item.id === event.target.value);
              if (!type) {
                return;
              }
              const { defaults } = type;
              props.onChange({
                ...plan,
                serviceTypeId: type.id,
                ...(plan.version === 0 &&
                  defaults && {
                    venue: plan.venue === current?.defaults?.venue ? defaults.venue : plan.venue,
                    timezone:
                      plan.timezone === current?.defaults?.timezone
                        ? defaults.timezone
                        : plan.timezone,
                    times: plan.times.map((slot) =>
                      slot.kind === 'service' &&
                      slot.dayOffset === 0 &&
                      slot.time === current?.defaults?.time
                        ? { ...slot, time: defaults.time }
                        : slot,
                    ),
                  }),
              });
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
        <PlanTopics value={plan} onChange={props.onChange} />
      </div>
      <PlanSchedule value={plan} onChange={props.onChange} />
      <PlanNotes value={plan} onChange={props.onChange} />
    </>
  );
}

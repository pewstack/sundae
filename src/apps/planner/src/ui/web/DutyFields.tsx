import { Button } from '@sundae/design-system/components/button';
import { Field } from '@sundae/design-system/components/field';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import type { CallRules, Plan, TeamPosition } from '../../contracts';
import { chronological, slotClock } from '../../Schedule';
import { attendsCall, serviceScope } from '../../Volunteers';
import { ServiceChoices } from './ServiceChoices';
import type { TeamProps } from './Team';
import { TeamError, TeamTime } from './TeamControls';

export function selectedStarts(ids: string[] | null) {
  return ids && ids.length > 1
    ? { serviceId: null, serviceIds: ids }
    : { serviceId: ids?.[0] ?? null };
}

export function DutyServices(props: {
  plan: Plan;
  value: string[] | null;
  exclude?: string[];
  onChange: (value: string[] | null) => void;
}) {
  const { plan, value, onChange } = props;
  const [multiple, setMultiple] = useState(Boolean(value && value.length > 1));
  const selected = value?.length === 0 ? 'calls' : value?.[0];
  const services = chronological(plan.times).filter(
    (slot) => slot.kind === 'service' && !props.exclude?.includes(slot.id),
  );
  return (
    <>
      <TeamTime
        plan={plan}
        exclude={props.exclude}
        multiple={services.length > 1}
        value={multiple ? 'multiple' : selected}
        onChange={(id) => {
          setMultiple(id === 'multiple');
          if (id !== 'multiple') {
            onChange(id ? [id] : null);
          } else if (!value) {
            onChange(services.map((slot) => slot.id));
          }
        }}
      />
      {multiple && (
        <ServiceChoices
          services={services}
          item={{ serviceIds: value }}
          invalid={value?.length === 0}
          onChange={onChange}
        />
      )}
    </>
  );
}

export function CallFields(props: {
  plan: Plan;
  defaults?: CallRules;
  value: CallRules;
  onChange: (value: CallRules) => void;
}) {
  const t = useTranslations('Planner');
  const { plan, defaults, value } = props;
  return chronological(plan.times)
    .filter((slot) => slot.kind !== 'service')
    .map((slot) => {
      const inherited = attendsCall({ calls: defaults, serviceId: null }, slot);
      const label = [t(slot.kind), slotClock(slot, plan.date), slot.label]
        .filter(Boolean)
        .join(' · ');
      return (
        <Field key={slot.id} label={label}>
          <NativeSelect
            value={String(value[slot.id] ?? '')}
            onChange={(event) => {
              const next = Object.fromEntries(
                Object.entries(value).filter(([id]) => id !== slot.id),
              );
              if (event.target.value) {
                next[slot.id] = event.target.value === 'true';
              }
              props.onChange(next);
            }}
          >
            <NativeSelectOption value="">
              {t('call_inherit')} · {t(inherited ? 'call_yes' : 'call_no')}
            </NativeSelectOption>
            <NativeSelectOption value="true">{t('call_yes')}</NativeSelectOption>
            <NativeSelectOption value="false">{t('call_no')}</NativeSelectOption>
          </NativeSelect>
        </Field>
      );
    });
}

export function DutyEditor(
  props: TeamProps & {
    entry: TeamPosition;
    mode: 'teamCalls' | 'duties' | 'attendance';
  },
) {
  const t = useTranslations('Planner');
  const { entry, plan, team, mode, save } = props;
  const group = entry.teamId ? team.teamCalls?.[entry.teamId] : undefined;
  const personal = mode === 'attendance';
  const position = mode === 'duties';
  const defaults = personal ? { ...group, ...entry.calls } : group;
  const initial = { attendance: entry.attendance, duties: entry.calls, teamCalls: group }[mode];
  const title = {
    attendance: t('person_calls'),
    duties: t('position_calls'),
    teamCalls: t('team_calls', { team: entry.group ?? '' }),
  }[mode];
  const [calls, setCalls] = useState(initial ?? {});
  const [ids, setIds] = useState(serviceScope(entry));
  const error = mode === 'teamCalls' && save.errorFor();
  const target = { id: plan.id, version: plan.version, calls };
  const submit = () => {
    if (mode === 'teamCalls' && entry.teamId) {
      void save.submit({ ...target, type: mode, teamId: entry.teamId });
    } else if (mode === 'duties') {
      void save.submit({ ...target, type: mode, positionId: entry.id, ...selectedStarts(ids) });
    } else if (mode === 'attendance') {
      void save.submit({ ...target, type: mode, positionId: entry.id });
    }
  };
  return (
    <details className="min-w-0 border-y border-border open:pb-2">
      <summary className="min-h-control cursor-pointer content-center text-label text-primary">
        {title}
      </summary>
      <div className="grid min-w-0 gap-2 pt-2">
        {personal && <p className="text-caption">{t('person_calls_hint')}</p>}
        {position && <DutyServices plan={plan} value={ids} onChange={setIds} />}
        <CallFields
          plan={plan}
          defaults={mode === 'teamCalls' ? undefined : defaults}
          value={calls}
          onChange={setCalls}
        />
        {error && <TeamError error={error} onRefresh={props.onRefresh} />}
        <Button variant="outline" disabled={position && ids?.length === 0} onClick={submit}>
          {t('save_calls')}
        </Button>
      </div>
    </details>
  );
}

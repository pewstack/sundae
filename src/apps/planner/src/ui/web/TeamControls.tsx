import { Alert } from '@sundae/design-system/components/alert';
import { Avatar, AvatarFallback } from '@sundae/design-system/components/avatar';
import { Badge } from '@sundae/design-system/components/badge';
import { Button } from '@sundae/design-system/components/button';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import {
  CircleCheckIcon,
  CircleXIcon,
  ClockIcon,
  MailMinusIcon,
  TriangleAlertIcon,
  UserPlusIcon,
  UserXIcon,
} from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslations } from 'use-intl';
import type {
  Plan,
  PlannerResult,
  ScheduleAction,
  ScheduleChange,
  Team,
  TeamPosition,
  Warnings,
} from '../../contracts';
import { roleCoverage } from '../../MultiWeek';
import { chronological, slotClock } from '../../Schedule';
import { positionGroup } from '../../Volunteers';

export function useScheduleChange(onChange: ScheduleAction) {
  const [error, setError] = useState<Exclude<PlannerResult, 'ok'>>();
  const [busy, setBusy] = useState(false);
  async function submit(change: ScheduleChange) {
    if (busy) {
      return false;
    }
    setBusy(true);
    setError(undefined);
    const result = await onChange(change).catch(() => 'failed' as const);
    setBusy(false);
    if (result !== 'ok') {
      setError(result);
    }
    return result === 'ok';
  }
  return { error, busy, submit };
}

export function useTeamChange(props: {
  onSchedule?: ScheduleAction;
  plan: Plan;
  team?: Team;
  changed: boolean;
}) {
  const { busy, error, submit } = useScheduleChange(async (change) =>
    props.onSchedule ? await props.onSchedule(change) : 'unavailable',
  );
  const [saved, setSaved] = useState<number>();
  const [source, setSource] = useState<{ team?: Team; positionId?: string }>();
  const currentError = source?.team === props.team ? error : undefined;
  const stale = props.changed || currentError === 'conflict';
  const pending = busy || saved === props.plan.version;
  const disabled = pending || stale;
  return {
    disabled,
    pending,
    stale,
    errorFor(positionId?: string) {
      // A stale snapshot blocks the whole board. Other failures belong to the
      // position or creation form that submitted the change.
      if (stale) {
        return 'conflict' as const;
      }
      return source?.positionId === positionId ? currentError : undefined;
    },
    async submit(change: ScheduleChange) {
      if (disabled) {
        return false;
      }
      setSource({
        team: props.team,
        positionId: 'positionId' in change ? change.positionId : undefined,
      });
      if (await submit(change)) {
        setSaved(props.plan.version);
        return true;
      }
      return false;
    },
  };
}

export function TeamError(props: { error: Exclude<PlannerResult, 'ok'>; onRefresh: () => void }) {
  const t = useTranslations('Planner');
  return (
    <Alert variant="destructive">
      {props.error === 'conflict' ? (
        <>
          {t('schedule_changed')}
          <Button variant="link" className="justify-self-start" onClick={props.onRefresh}>
            {t('refresh')}
          </Button>
        </>
      ) : (
        t(props.error)
      )}
    </Alert>
  );
}

export function Initials(props: { name: string; compact?: boolean }) {
  const initials = props.name
    .trim()
    .split(/\s+/u)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join('');
  return (
    <Avatar aria-hidden="true" className={props.compact ? undefined : 'size-10'}>
      <AvatarFallback>{initials.toUpperCase()}</AvatarFallback>
    </Avatar>
  );
}

export function WarningLabels(props: { warnings: Warnings }) {
  const t = useTranslations('Planner');
  return (
    <>
      {props.warnings.preferences?.map((key) => (
        <Badge key={key} variant="warning">
          {t(key)}
        </Badge>
      ))}
      {props.warnings.overlap && (
        <Badge variant="warning">
          <TriangleAlertIcon aria-hidden="true" />
          {t('overlap')}
        </Badge>
      )}
      {props.warnings.unavailable && (
        <Badge variant="warning">
          <TriangleAlertIcon aria-hidden="true" />
          {t('date_conflict')}
        </Badge>
      )}
    </>
  );
}

const statuses = {
  open: { variant: 'warning', icon: UserPlusIcon },
  assigned: { variant: 'secondary', icon: MailMinusIcon },
  pending: { variant: 'info', icon: ClockIcon },
  accepted: { variant: 'success', icon: CircleCheckIcon },
  declined: { variant: 'destructive', icon: CircleXIcon },
  revoked: { variant: 'warning', icon: UserXIcon },
} as const;

export function ResponseBadge(props: { status: TeamPosition['status'] }) {
  const t = useTranslations('Planner');
  const { icon: Icon, variant } = statuses[props.status];
  return (
    <Badge variant={variant}>
      <Icon aria-hidden="true" />
      {t(`status_${props.status}`)}
    </Badge>
  );
}

export function PositionStatus(props: {
  entry: Pick<TeamPosition, 'status' | 'overlap' | 'unavailable' | 'preferences'>;
}) {
  return (
    <>
      <ResponseBadge status={props.entry.status} />
      <WarningLabels warnings={props.entry} />
    </>
  );
}

export function teamGroups(positions: TeamPosition[]) {
  return Map.groupBy(positions, (entry) =>
    JSON.stringify(entry.teamId ? ['team', entry.teamId] : ['label', positionGroup(entry.group)]),
  );
}

export function staffing(positions: TeamPosition[]) {
  const { accepted, required } = roleCoverage(positions);
  return {
    count: accepted,
    total: required,
    open: positions.filter((row) => row.status === 'open' || row.signup).length,
  };
}

export function GroupField(props: {
  team: Team;
  value: string;
  onChange: (group: string) => void;
}) {
  const t = useTranslations('Planner');
  const id = useId();
  return (
    <>
      <Field label={t('position_group')} description={t('group_hint')}>
        <Input
          list={id}
          maxLength={100}
          value={props.value}
          onChange={(event) => {
            props.onChange(event.target.value);
          }}
        />
      </Field>
      <datalist id={id}>
        {[
          ...new Set(
            props.team.positions
              .filter((row) => !row.teamId)
              .map((row) => positionGroup(row.group)),
          ),
        ].map(
          (group) =>
            group && (
              <option key={group} value={group}>
                {group}
              </option>
            ),
        )}
      </datalist>
    </>
  );
}

export function TeamTime(props: {
  plan: Plan;
  value?: string;
  exclude?: string[];
  filter?: boolean;
  multiple?: boolean;
  onChange: (id: string) => void;
}) {
  const t = useTranslations('Planner');
  return (
    <Field label={t(props.filter ? 'team_time' : 'service')} className="max-w-full">
      <NativeSelect
        value={props.value ?? ''}
        onChange={(event) => {
          props.onChange(event.target.value);
        }}
      >
        {props.value === 'calls' && (
          <NativeSelectOption value="calls" disabled>
            {t('calls_only')}
          </NativeSelectOption>
        )}
        <NativeSelectOption value="">{t('all_services')}</NativeSelectOption>
        {props.multiple && (
          <NativeSelectOption value="multiple">{t('choose_starts')}</NativeSelectOption>
        )}
        {chronological(props.plan.times)
          .filter(
            (slot) =>
              (props.filter ?? false) ||
              (slot.kind === 'service' && !props.exclude?.includes(slot.id)),
          )
          .map((slot) => (
            <NativeSelectOption key={slot.id} value={slot.id}>
              {[
                slot.kind !== 'service' && t(slot.kind),
                slotClock(slot, props.plan.date),
                slot.label,
              ]
                .filter(Boolean)
                .join(' · ')}
            </NativeSelectOption>
          ))}
      </NativeSelect>
    </Field>
  );
}

import { Alert } from '@sundae/design-system/components/alert';
import { Badge } from '@sundae/design-system/components/badge';
import { Button } from '@sundae/design-system/components/button';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { BellIcon, PlusIcon, SendIcon, Trash2Icon } from 'lucide-react';
import { useState } from 'react';
import { useFormatter, useTranslations } from 'use-intl';
import type {
  Plan,
  PlannerResult,
  ScheduleAction,
  ScheduleChange,
  Team,
  TeamPosition,
} from '../../contracts';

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

export function PositionStatus(props: {
  entry: Pick<TeamPosition, 'status' | 'overlap' | 'unavailable'>;
}) {
  const t = useTranslations('Planner');
  const { status, overlap, unavailable } = props.entry;
  const variant = {
    open: 'outline',
    assigned: 'secondary',
    pending: 'info',
    accepted: 'published',
    declined: 'destructive',
    revoked: 'warning',
  } as const;
  return (
    <>
      <Badge variant={variant[status]}>{t(`status_${status}`)}</Badge>
      {overlap && <Badge variant="warning">{t('overlap')}</Badge>}
      {unavailable && <Badge variant="warning">{t('date_conflict')}</Badge>}
    </>
  );
}

type TeamProps = { plan: Plan; team: Team; onChange: ScheduleAction };

function DeliveryStatus(props: { entry: TeamPosition; plan: Plan }) {
  const { entry, plan } = props;
  const t = useTranslations('Planner');
  const format = useFormatter();
  if (!entry.delivery || !entry.lastSent) {
    return null;
  }
  return (
    <output className="text-caption text-subtle-foreground">
      {t(entry.reminder ? 'reminder' : 'request')} ·{' '}
      {format.dateTime(new Date(entry.lastSent), {
        timeZone: plan.timezone,
        dateStyle: 'short',
        timeStyle: 'short',
      })}{' '}
      · {t(`delivery_${entry.delivery}`)}
    </output>
  );
}

function PositionHeading(props: { plan: Plan; entry: TeamPosition }) {
  const { plan, entry } = props;
  const t = useTranslations('Planner');
  const time = plan.times.find((slot) => slot.id === entry.serviceId);
  return (
    <div className="flex flex-wrap items-center gap-2" aria-live="polite">
      <h4 className="text-heading-4">{entry.name}</h4>
      <span className="text-caption text-subtle-foreground">{time?.time ?? t('all_services')}</span>
      <PositionStatus entry={entry} />
      {entry.volunteer && (
        <span className="text-body-sm">{entry.volunteer.name || t('unnamed')}</span>
      )}
    </div>
  );
}

function withdrawOnlyFor(team: Team, entry: TeamPosition) {
  return (
    Boolean(team.withdrawOnly) ||
    (entry.serviceId && team.endedServiceIds?.includes(entry.serviceId))
  );
}

function PositionRow(props: TeamProps & { entry: TeamPosition }) {
  const { plan, entry, team } = props;
  const t = useTranslations('Planner');

  const { busy, error, submit } = useScheduleChange(props.onChange);
  const current = entry.volunteer?.userId ?? '';
  const [choice, setChoice] = useState(current);
  const withdrawOnly = withdrawOnlyFor(team, entry);
  const selected = withdrawOnly ? '' : choice;
  const target = { id: plan.id, version: plan.version, positionId: entry.id };
  const assign = entry.status === 'open' ? 'assign' : 'replace';
  const action = selected ? assign : 'withdraw';
  return (
    <li className="grid min-w-0 gap-2 py-3">
      <PositionHeading plan={plan} entry={entry} />
      <fieldset disabled={busy} className="grid min-w-0 gap-2" aria-label={entry.name}>
        <div className="flex flex-wrap items-center gap-2">
          {!withdrawOnly && (
            <NativeSelect
              aria-label={t('volunteer_for', { name: entry.name })}
              value={selected}
              onChange={(event) => {
                setChoice(event.target.value);
              }}
              className="max-w-full"
            >
              <NativeSelectOption value="">{t('unassigned')}</NativeSelectOption>
              {team.volunteers.map((user) => (
                <NativeSelectOption key={user.userId} value={user.userId}>
                  {user.name || t('unnamed')}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          )}
          {withdrawOnly || selected !== current || entry.status === 'revoked' ? (
            <Button
              variant="outline"
              onClick={() => {
                void submit({
                  ...target,
                  type: 'assign',
                  userId: selected || null,
                });
              }}
            >
              {t(action)}
            </Button>
          ) : (
            <>
              {entry.status === 'assigned' && (
                <Button
                  onClick={() => {
                    void submit({ ...target, type: 'request' });
                  }}
                >
                  <SendIcon aria-hidden="true" />
                  {t('send_request')}
                </Button>
              )}
              {entry.status === 'pending' && entry.canRemind && (
                <Button
                  variant="outline"
                  onClick={() => {
                    void submit({ ...target, type: 'remind' });
                  }}
                >
                  <BellIcon aria-hidden="true" />
                  {t('remind')}
                </Button>
              )}
              {entry.status === 'pending' && entry.canRetry && (
                <Button
                  variant="outline"
                  onClick={() => {
                    void submit({ ...target, type: 'retry' });
                  }}
                >
                  {t('retry')}
                </Button>
              )}
              {entry.status === 'open' && (
                <Button
                  variant="destructive-ghost"
                  size="icon"
                  aria-label={t('remove_position', { name: entry.name })}
                  onClick={() => {
                    void submit({ ...target, type: 'remove' });
                  }}
                >
                  <Trash2Icon aria-hidden="true" />
                </Button>
              )}
            </>
          )}
        </div>
      </fieldset>
      <DeliveryStatus entry={entry} plan={plan} />
      {error && (
        <Alert variant="destructive">{t(error === 'conflict' ? 'schedule_changed' : error)}</Alert>
      )}
    </li>
  );
}

export function ServiceTeam(props: TeamProps) {
  const t = useTranslations('Planner');
  const { plan, team } = props;
  const { error, busy, submit } = useScheduleChange(props.onChange);
  const [name, setName] = useState('');
  const [serviceId, setServiceId] = useState('');
  const count = team.positions.filter((row) => row.status === 'accepted').length;
  return (
    <section className="grid min-w-0 gap-2 print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-heading-3 text-heading">{t('team')}</h3>
        {!team.withdrawOnly && (
          <Badge>{t('confirmed', { count, total: team.positions.length })}</Badge>
        )}
      </div>
      <p className="text-body-sm text-subtle-foreground">
        {t(team.withdrawOnly ? 'schedule_locked' : 'team_hint')}
      </p>
      <ul className="min-w-0 divide-y divide-border">
        {team.positions.map((entry) => (
          <PositionRow
            key={JSON.stringify([
              entry.id,
              entry.volunteer?.userId,
              entry.overlap,
              entry.unavailable,
            ])}
            {...props}
            entry={entry}
          />
        ))}
      </ul>
      {!team.withdrawOnly && team.positions.length < 100 && (
        <form
          className="flex min-w-0 flex-wrap items-end gap-2"
          onSubmit={async (event) => {
            event.preventDefault();
            if (
              await submit({
                type: 'position',
                id: plan.id,
                version: plan.version,
                name,
                serviceId: serviceId || null,
              })
            ) {
              setName('');
              document.querySelector<HTMLElement>('#planner-position')?.focus();
            }
          }}
        >
          <Field label={t('position')} className="min-w-0 flex-auto">
            <Input
              id="planner-position"
              required
              maxLength={100}
              value={name}
              onChange={(event) => {
                setName(event.target.value);
              }}
            />
          </Field>
          <Field label={t('service')} className="min-w-0">
            <NativeSelect
              value={serviceId}
              onChange={(event) => {
                setServiceId(event.target.value);
              }}
            >
              <NativeSelectOption value="">{t('all_services')}</NativeSelectOption>
              {plan.times
                .filter(
                  (slot) => slot.kind === 'service' && !team.endedServiceIds?.includes(slot.id),
                )
                .map((slot) => (
                  <NativeSelectOption key={slot.id} value={slot.id}>
                    {slot.time}
                  </NativeSelectOption>
                ))}
            </NativeSelect>
          </Field>
          <Button type="submit" variant="outline" loading={busy} disabled={!name.trim()}>
            <PlusIcon aria-hidden="true" />
            {t('add_position')}
          </Button>
        </form>
      )}
      {error && <Alert variant="destructive">{t(error)}</Alert>}
    </section>
  );
}

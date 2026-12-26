import { Alert } from '@sundae/design-system/components/alert';
import { Badge } from '@sundae/design-system/components/badge';
import { Button } from '@sundae/design-system/components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@sundae/design-system/components/dialog';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { Progress } from '@sundae/design-system/components/progress';
import { cn } from '@sundae/design-system/lib/utils';
import { ChevronDownIcon, PlusIcon } from 'lucide-react';
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { useTranslations } from 'use-intl';
import type {
  CallRules,
  CandidateAction,
  DutyScope,
  Ministry,
  Plan,
  PlanTime,
  Team,
  TeamPosition,
} from '../../contracts';
import { canAssignPosition } from '../../permissions';
import type { PlannerRights } from '../../permissions';
import { slotClock } from '../../Schedule';
import { attendsTime, serviceScope, sameServices, positionGroup } from '../../Volunteers';
import { DutyServices, CallFields, selectedStarts } from './DutyFields';
import type { useTeamChange } from './TeamControls';
import {
  GroupField,
  Initials,
  PositionStatus,
  staffing,
  TeamError,
  teamGroups,
} from './TeamControls';

export type TeamProps = {
  rights: PlannerRights;
  plan: Plan;
  team: Team;
  lookup?: CandidateAction;
  save: ReturnType<typeof useTeamChange>;
  onRefresh: () => void;
};

export function dutyRestriction(props: TeamProps, entry: TeamPosition) {
  if (props.plan.cancelled) {
    return 'schedule_locked';
  }
  const { team } = props;
  const ended = entry.ended ?? (entry.serviceId && team.endedServiceIds?.includes(entry.serviceId));
  return team.withdrawOnly || ended ? 'duty_ended' : undefined;
}

export function assignmentLookup(props: TeamProps, entry: TeamPosition) {
  const blocked =
    props.save.stale ||
    Boolean(entry.unlinked) ||
    !canAssignPosition(props.rights, entry.led) ||
    dutyRestriction(props, entry);
  return blocked ? undefined : props.lookup;
}

function defaultsPresent(
  team: Team,
  selection: DutyScope & { ministry?: Ministry; roleId: string },
) {
  const { ministry, roleId } = selection;
  if (!ministry || roleId) {
    return false;
  }
  return ministry.positions.every(
    (role) =>
      team.positions.filter(
        (slot) =>
          slot.teamId === ministry.id &&
          slot.teamPositionId === role.id &&
          sameServices(slot, selection) &&
          slot.seat &&
          slot.seat <= role.needed,
      ).length >= role.needed,
  );
}

function initialDuties(slot?: PlanTime) {
  const ids = slot?.kind === 'service' ? [slot.id] : null;
  const calls: CallRules = slot && slot.kind !== 'service' ? { [slot.id]: true } : {};
  return { ids, calls };
}

function AddPosition(
  props: TeamProps & {
    group: string | null;
    teamId?: string;
    version: number;
    slot?: PlanTime;
    onClose: () => void;
  },
) {
  const t = useTranslations('Planner');
  const [name, setName] = useState('');
  const [teamId, setTeamId] = useState(props.teamId ?? '');
  const [roleId, setRoleId] = useState('');
  const ministry = props.team.ministries?.find((row) => row.id === teamId);
  const [group, setGroup] = useState(props.group ?? '');
  const initial = initialDuties(props.slot);
  const [ids, setIds] = useState(initial.ids);
  const [calls, setCalls] = useState(initial.calls);
  const { version, save } = props;
  const target = {
    id: props.plan.id,
    version,
    ...selectedStarts(ids),
    ...(Object.keys(calls).length && { calls }),
  };
  const invalid = ids?.length === 0 || (!name.trim() && !ministry);
  const full = defaultsPresent(props.team, { ministry, roleId, ...target });
  const stale = version !== props.plan.version;
  const error = stale ? 'conflict' : save.errorFor();
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !save.pending) {
          props.onClose();
        }
      }}
    >
      <DialogContent data-private="">
        <DialogHeader>
          <DialogTitle>{t('add_position')}</DialogTitle>
          <DialogDescription>{t('team_hint')}</DialogDescription>
        </DialogHeader>
        <form
          className="grid min-w-0 gap-3"
          onSubmit={async (event) => {
            event.preventDefault();
            if (
              !stale &&
              !invalid &&
              (await save.submit(
                ministry
                  ? {
                      type: 'ministry',
                      ...target,
                      teamId: ministry.id,
                      teamVersion: ministry.version,
                      teamPositionId: roleId || undefined,
                    }
                  : {
                      type: 'position',
                      ...target,
                      name: name.trim(),
                      group: positionGroup(group),
                    },
              ))
            ) {
              props.onClose();
            }
          }}
        >
          <fieldset className="grid min-w-0 gap-3" disabled={save.disabled || stale}>
            {props.team.ministries?.length && (
              <Field label={t('ministry')}>
                <NativeSelect
                  value={teamId}
                  onChange={(event) => {
                    setTeamId(event.target.value);
                    setRoleId('');
                  }}
                >
                  <NativeSelectOption value="">{t('custom_position')}</NativeSelectOption>
                  {props.team.ministries.map((row) => (
                    <NativeSelectOption key={row.id} value={row.id}>
                      {row.name}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </Field>
            )}
            {ministry ? (
              <Field label={t('position')} description={full ? t('defaults_present') : undefined}>
                <NativeSelect
                  value={roleId}
                  onChange={(event) => {
                    setRoleId(event.target.value);
                  }}
                >
                  <NativeSelectOption value="">{t('team_defaults')}</NativeSelectOption>
                  {ministry.positions.map((row) => (
                    <NativeSelectOption key={row.id} value={row.id}>
                      {row.name}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </Field>
            ) : (
              <>
                <Field label={t('position')}>
                  <Input
                    required
                    maxLength={100}
                    value={name}
                    onChange={(event) => {
                      setName(event.target.value);
                    }}
                  />
                </Field>
                <GroupField team={props.team} value={group} onChange={setGroup} />
              </>
            )}
            <DutyServices
              exclude={props.team.endedServiceIds}
              plan={props.plan}
              value={ids}
              onChange={setIds}
            />
            <CallFields
              plan={props.plan}
              defaults={props.team.teamCalls?.[teamId]}
              value={calls}
              onChange={setCalls}
            />
          </fieldset>
          {error && <TeamError error={error} onRefresh={props.onRefresh} />}
          <DialogFooter>
            <Button variant="outline" disabled={save.pending} onClick={props.onClose}>
              {t('close')}
            </Button>
            <Button
              type="submit"
              loading={save.pending}
              disabled={full || invalid || stale || save.disabled}
            >
              {t('add_position')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function BoardCoverage(props: { positions: TeamPosition[] }) {
  const t = useTranslations('Planner');
  const { count, total, open } = staffing(props.positions);
  const label = total ? t('confirmed', { count, total }) : t('no_positions');
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-3 py-3" aria-live="polite">
      <h3 className="text-heading-3 text-heading">{label}</h3>
      {total > 0 && (
        <>
          <Progress className="h-2 min-w-16 flex-1" value={count} max={total} aria-label={label} />
          <Badge variant={open ? 'warning' : 'success'}>{t('open_count', { count: open })}</Badge>
        </>
      )}
    </div>
  );
}

function PositionRow(props: {
  plan: Plan;
  entry: TeamPosition;
  selected: boolean;
  canAssign: boolean;
  onSelect: (id: string) => void;
}) {
  const t = useTranslations('Planner');
  const { entry, plan } = props;
  const services = serviceScope(entry);
  const starts = plan.times.filter((time) => services?.includes(time.id));
  const name = entry.volunteer && (entry.volunteer.name || t('unnamed'));
  return (
    <li className="min-w-0 py-1">
      <Button
        id={`planner-position-${entry.id}`}
        variant="ghost"
        className={cn(
          'w-full justify-start gap-3 px-2 py-2 text-start text-foreground aria-pressed:bg-accent',
          entry.status === 'open' &&
            'border border-dashed border-warning aria-pressed:bg-warning-soft',
        )}
        aria-pressed={props.selected}
        onClick={() => {
          props.onSelect(entry.id);
        }}
      >
        {name && <Initials name={name} />}
        <span className="grid min-w-0 flex-1 gap-1">
          <span className="flex flex-wrap items-baseline gap-x-2 text-body-sm">
            {entry.name}
            {entry.seat && ` · ${entry.seat}`}
            <span className="text-caption text-subtle-foreground">
              {starts.length
                ? starts
                    .map((slot) =>
                      [slotClock(slot, plan.date), slot.label].filter(Boolean).join(' · '),
                    )
                    .join(', ')
                : t(services ? 'calls_only' : 'all_services')}
            </span>
          </span>
          {name && <strong className="text-heading-4 text-heading">{name}</strong>}
          <span className="flex flex-wrap items-center gap-1">
            <PositionStatus entry={entry} />
            {entry.signup && <Badge variant="info">{t('signup_sheet')}</Badge>}
            {entry.seekingCover && <Badge variant="info">{t('seeking_cover')}</Badge>}
            {props.canAssign && (
              <span className="ms-auto text-button-sm text-primary underline underline-offset-4">
                {t('assign_action')}
              </span>
            )}
          </span>
        </span>
      </Button>
    </li>
  );
}

export type TeamFocus = { group: string | null };

function PositionGroup(props: {
  plan: Plan;
  group: string | null;
  entries: TeamPosition[];
  selected?: TeamPosition;
  disabled: boolean;
  canAssign: (entry: TeamPosition) => boolean;
  focus?: TeamFocus;
  onAdd?: (button: HTMLButtonElement) => void;
  onSelect: (id: string) => void;
}) {
  const t = useTranslations('Planner');
  const { count, total } = staffing(props.entries);
  const group = props.group ?? t('ungrouped');
  const id = useId();
  const heading = useRef<HTMLButtonElement>(null);
  const { focus } = props;
  const [collapsed, setCollapsed] = useState<{ focus?: TeamFocus }>();
  const active = props.entries.some((entry) => entry.id === props.selected?.id);
  const expanded = active || !collapsed || collapsed.focus !== focus;
  useLayoutEffect(() => {
    if (focus) {
      heading.current?.focus();
    }
  }, [focus]);
  return (
    <section className="min-w-0" aria-label={group}>
      <div className="flex items-center rounded-sm bg-accent px-1 py-1">
        <h3 className="min-w-0 flex-1">
          <Button
            ref={heading}
            variant="ghost"
            className="w-full flex-wrap justify-start gap-2 px-1 text-start text-heading-3 text-heading"
            aria-expanded={expanded}
            aria-controls={id}
            aria-disabled={active}
            onClick={() => {
              if (!active) {
                setCollapsed(expanded ? { focus } : undefined);
              }
            }}
          >
            <ChevronDownIcon className={expanded ? undefined : '-rotate-90'} aria-hidden="true" />
            {group}
            {props.entries[0]?.teamId && <Badge variant="secondary">{t('ministry')}</Badge>}
            {!props.plan.cancelled && (
              <span className="text-body-sm" data-numeric>
                <span aria-hidden="true">
                  {count}/{total}
                </span>
                <span className="sr-only">{t('confirmed', { count, total })}</span>
              </span>
            )}
          </Button>
        </h3>
        {props.onAdd && (
          <Button
            size="icon"
            variant="ghost"
            disabled={props.disabled}
            aria-label={t('add_in_group', { group })}
            onClick={(event) => {
              props.onAdd?.(event.currentTarget);
            }}
          >
            <PlusIcon aria-hidden="true" />
          </Button>
        )}
      </div>
      <ul id={id} hidden={!expanded} className="min-w-0 divide-y divide-border">
        {props.entries.map((entry) => (
          <PositionRow
            key={entry.id}
            plan={props.plan}
            entry={entry}
            selected={entry.id === props.selected?.id}
            canAssign={entry.status === 'open' && props.canAssign(entry)}
            onSelect={props.onSelect}
          />
        ))}
      </ul>
    </section>
  );
}

export function ServiceTeam(
  props: TeamProps & {
    selected?: TeamPosition;
    serviceId?: string;
    missing: boolean;
    focus?: TeamFocus;
    onSelect: (id: string) => void;
  },
) {
  const t = useTranslations('Planner');
  const { plan, team, serviceId } = props;
  const board = useRef<HTMLElement>(null);
  const [add, setAdd] = useState<{
    group: string | null;
    teamId?: string;
    button: HTMLButtonElement;
    version: number;
  }>();
  const ended =
    Boolean(team.withdrawOnly) || (serviceId && team.endedServiceIds?.includes(serviceId));
  const slot = plan.times.find((time) => time.id === serviceId);
  const positions = team.positions.filter((row) =>
    attendsTime({ ...row, teamCalls: team.teamCalls }, slot),
  );
  const groups = teamGroups(positions);
  const canAdd =
    props.rights.canManagePositions && !plan.cancelled && !ended && team.positions.length < 100;
  return (
    <section
      className="@container/teams grid min-w-0 gap-2 border-t border-border print:hidden"
      ref={board}
      tabIndex={-1}
      aria-label={t('team')}
    >
      {!props.selected && !add && props.save.stale && (
        <TeamError error="conflict" onRefresh={props.onRefresh} />
      )}
      {props.missing && <Alert variant="warning">{t('position_missing')}</Alert>}
      {plan.cancelled ? (
        <Alert variant="warning">{t('schedule_locked')}</Alert>
      ) : (
        <BoardCoverage positions={positions} />
      )}
      {!plan.cancelled && ended && <Alert variant="warning">{t('duty_ended')}</Alert>}
      <div className="grid min-w-0 gap-3 @md/teams:grid-cols-2 @2xl/teams:grid-cols-3">
        {[...groups].map(([group, entries]) => (
          <PositionGroup
            key={group ?? ''}
            plan={plan}
            group={positionGroup(entries[0]?.group)}
            entries={entries}
            selected={props.selected}
            disabled={props.save.disabled}
            canAssign={(entry) => !props.save.pending && Boolean(assignmentLookup(props, entry))}
            focus={props.focus?.group === group ? props.focus : undefined}
            onSelect={props.onSelect}
            onAdd={
              canAdd && !entries[0]?.unlinked
                ? (button) => {
                    setAdd({
                      group: positionGroup(entries[0]?.group),
                      teamId: entries[0]?.teamId ?? undefined,
                      button,
                      version: plan.version,
                    });
                  }
                : undefined
            }
          />
        ))}
      </div>
      {canAdd && (
        <Button
          className="justify-self-start"
          variant="outline"
          disabled={props.save.disabled}
          onClick={(event) => {
            setAdd({ group: null, button: event.currentTarget, version: plan.version });
          }}
        >
          <PlusIcon aria-hidden="true" />
          {t('add_position')}
        </Button>
      )}
      {add && canAdd && (
        <AddPosition
          {...props}
          group={add.group}
          teamId={add.teamId}
          slot={slot}
          version={add.version}
          onClose={() => {
            setAdd(undefined);
            requestAnimationFrame(() => {
              if (add.button.isConnected && !add.button.disabled) {
                add.button.focus();
              } else {
                board.current?.focus();
              }
            });
          }}
        />
      )}
    </section>
  );
}

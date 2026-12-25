import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@sundae/design-system/components/dialog';
import { BellIcon, SendIcon, Trash2Icon, XIcon } from 'lucide-react';
import { useState } from 'react';
import { useFormatter, useTranslations } from 'use-intl';
import type { CandidateAction, Plan, TeamPosition } from '../../contracts';
import { canAssignPosition, canSendForPosition } from '../../permissions';
import { chronological, slotClock } from '../../Schedule';
import { dutyTimes, positionGroup } from '../../Volunteers';
import { DutyEditor } from './DutyFields';
import { fitPanel } from './PanelLayout';
import type { TeamProps } from './Team';
import { GroupField, Initials, PositionStatus, TeamError } from './TeamControls';
import { useVolunteerPicker, VolunteerAssignment, VolunteerPicker } from './VolunteerPicker';

type PickerProps = TeamProps & {
  entry: TeamPosition;
  lookup?: CandidateAction;
  modal: boolean;
  onClose: () => void;
  onVerify: () => Promise<boolean>;
};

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
      {entry.retryAt && (
        <span className="block">
          {t('email_paused', {
            time: format.dateTime(new Date(entry.retryAt), {
              timeZone: plan.timezone,
              dateStyle: 'short',
              timeStyle: 'medium',
            }),
          })}
        </span>
      )}
    </output>
  );
}

function Assignment(props: PickerProps & { locked: boolean }) {
  const { entry, plan, save } = props;
  const t = useTranslations('Planner');
  const target = { id: plan.id, version: plan.version, positionId: entry.id };
  const canSend =
    !entry.ineligible && !entry.unlinked && canSendForPosition(props.rights, entry.led);
  const name = entry.volunteer && (entry.volunteer.name || t('unnamed'));
  return (
    <div className="grid min-w-0 gap-2">
      <div className="flex flex-wrap items-center gap-2" aria-live="polite">
        {name && (
          <>
            <Initials name={name} />
            <strong className="text-heading-4">{name}</strong>
          </>
        )}
        <PositionStatus entry={entry} />
      </div>
      <DeliveryStatus entry={entry} plan={plan} />
      <div className="flex flex-wrap gap-2">
        {canSend && !props.locked && entry.status === 'assigned' && (
          <Button
            onClick={() => {
              void save.submit({ ...target, type: 'request' });
            }}
          >
            <SendIcon aria-hidden="true" />
            {t('send_request')}
          </Button>
        )}
        {canSend && !props.locked && entry.status === 'pending' && entry.canRemind && (
          <Button
            variant="outline"
            onClick={() => {
              void save.submit({ ...target, type: 'remind' });
            }}
          >
            <BellIcon aria-hidden="true" />
            {t('remind')}
          </Button>
        )}
        {canSend && !props.locked && entry.status === 'pending' && entry.canRetry && (
          <Button
            variant="outline"
            onClick={() => {
              void save.submit({ ...target, type: 'retry' });
            }}
          >
            {t('retry')}
          </Button>
        )}
        {canAssignPosition(props.rights, entry.led) && (!plan.cancelled || entry.locksSchedule) && (
          <Button
            variant="destructive-ghost"
            onClick={() => {
              void save.submit({ ...target, type: 'assign', userId: null });
            }}
          >
            {t('withdraw')}
          </Button>
        )}
      </div>
    </div>
  );
}

function PositionSettings(props: PickerProps & { locked: boolean }) {
  const t = useTranslations('Planner');
  const { entry, team, plan, save } = props;
  const [moving, setMoving] = useState(false);
  const [group, setGroup] = useState(positionGroup(entry.group) ?? '');
  const target = { id: plan.id, version: plan.version, positionId: entry.id };
  const label = t('remove_position', { name: entry.name });
  const remove = entry.status === 'open' && (
    <Button
      variant="destructive-ghost"
      size={props.locked ? 'default' : 'icon'}
      aria-label={label}
      onClick={async () => {
        if (await save.submit({ ...target, type: 'remove' })) {
          props.onClose();
        }
      }}
    >
      <Trash2Icon aria-hidden="true" />
      {props.locked && label}
    </Button>
  );
  if (props.locked || entry.teamId) {
    return remove;
  }
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          aria-expanded={moving}
          onClick={() => {
            setMoving(!moving);
          }}
        >
          {t('move_group')}
        </Button>
        {remove}
      </div>
      {moving && (
        <form
          className="grid min-w-0 gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void save.submit({ ...target, type: 'regroup', group: positionGroup(group) });
          }}
        >
          <GroupField team={team} value={group} onChange={setGroup} />
          <Button type="submit" disabled={positionGroup(group) === positionGroup(entry.group)}>
            {t('save_group')}
          </Button>
        </form>
      )}
    </>
  );
}

function dutyRestriction(props: PickerProps) {
  const { entry, team, plan } = props;
  if (plan.cancelled) {
    return 'schedule_locked';
  }
  const ended = entry.ended ?? (entry.serviceId && team.endedServiceIds?.includes(entry.serviceId));
  return team.withdrawOnly || ended ? 'duty_ended' : undefined;
}

function DutySettings(props: PickerProps) {
  const { entry, plan } = props;
  if (
    plan.cancelled ||
    entry.unlinked ||
    entry.locksSchedule ||
    entry.status === 'declined' ||
    entry.status === 'pending' ||
    entry.status === 'accepted'
  ) {
    return null;
  }
  const hasCalls = plan.times.some((slot) => slot.kind !== 'service');
  return (
    <>
      {hasCalls && canAssignPosition(props.rights, entry.led) && entry.status === 'assigned' && (
        <DutyEditor {...props} mode="attendance" />
      )}
      {props.rights.canManagePositions && <DutyEditor {...props} mode="duties" />}
      {props.rights.canManagePositions && entry.teamId && hasCalls && (
        <DutyEditor {...props} mode="teamCalls" />
      )}
    </>
  );
}

function SheetControls(props: PickerProps & { locked: boolean }) {
  const { entry, plan, save, locked } = props;
  const target = { id: plan.id, version: plan.version, positionId: entry.id };
  const t = useTranslations('Planner');
  return (
    <>
      {entry.declineReason && (
        <p className="text-body-sm whitespace-pre-wrap">
          {t('reason_given', { reason: entry.declineReason })}
        </p>
      )}
      {!locked &&
        entry.signup !== undefined &&
        (entry.signup ||
          (!entry.unlinked && (entry.status === 'open' || entry.status === 'declined'))) &&
        canAssignPosition(props.rights, entry.led) && (
          <Button
            variant="outline"
            onClick={() => {
              void save.submit({ ...target, type: 'sheet', open: !entry.signup });
            }}
          >
            {t(entry.signup ? 'close_signup' : 'open_signup')}
          </Button>
        )}
    </>
  );
}

function replacing(entry: TeamPosition) {
  return entry.status === 'declined' ? entry.volunteer?.userId : undefined;
}

function PositionActions(props: PickerProps & { picker: ReturnType<typeof useVolunteerPicker> }) {
  const t = useTranslations('Planner');
  const { entry, plan, save } = props;
  const target = { id: plan.id, version: plan.version, positionId: entry.id };
  const restriction = dutyRestriction(props);
  const locked = Boolean(restriction);
  const { people } = props.picker;
  const canAssign = Array.isArray(people);
  const error = people === null ? 'conflict' : save.errorFor(entry.id);
  return (
    <>
      <div className="grid min-h-0 min-w-0 scroll-py-3 content-start gap-3 overflow-y-auto overscroll-contain px-1 py-1">
        {entry.unlinked && <Alert variant="warning">{t('team_unlinked')}</Alert>}
        {!entry.unlinked && entry.ineligible && (
          <Alert variant="warning">{t('no_longer_eligible')}</Alert>
        )}
        {restriction && <Alert variant="warning">{t(restriction)}</Alert>}
        {error && <TeamError error={error} onRefresh={props.onRefresh} />}
        {people === 'failed' && (
          <Alert variant="destructive">
            {t('lookup_failed')}
            <Button variant="outline" onClick={props.onRefresh}>
              {t('refresh')}
            </Button>
          </Alert>
        )}
        {save.pending && <output>{t('saving_team')}</output>}
        <fieldset
          disabled={save.disabled || people === null || people === 'failed'}
          className="grid min-w-0 gap-3"
        >
          {entry.status !== 'open' && <Assignment {...props} locked={locked} />}
          {props.rights.canManagePositions && !plan.cancelled && (
            <PositionSettings {...props} locked={locked} />
          )}
          <SheetControls {...props} locked={locked} />
          <DutySettings {...props} />
          {people === 'loading' && <output>{t('loading_people')}</output>}
          {canAssign && (
            <VolunteerPicker picker={props.picker} role={entry.name} replacing={replacing(entry)} />
          )}
        </fieldset>
      </div>
      {canAssign && (
        <VolunteerAssignment
          picker={props.picker}
          disabled={save.disabled}
          replace={entry.status !== 'open'}
          onAssign={(person) => {
            void save.submit({
              ...target,
              type: 'assign',
              userId: person.userId,
              reviewedWarnings: {
                overlap: person.overlap,
                unavailable: person.unavailable,
                ...(person.preferences && { preferences: person.preferences }),
              },
            });
          }}
        />
      )}
    </>
  );
}

function focusHeading(element: HTMLHeadingElement | null) {
  element?.focus();
}

export function TeamPicker(props: PickerProps) {
  const t = useTranslations('Planner');
  const { entry, plan } = props;
  const restriction = dutyRestriction(props);
  // Keep the search and choice when a resize replaces the panel with a dialog.
  const canAssign = !entry.unlinked && canAssignPosition(props.rights, entry.led);
  const picker = useVolunteerPicker({
    lookup: !canAssign || restriction || props.save.stale ? undefined : props.lookup,
    target: { id: plan.id, version: plan.version, positionId: entry.id },
    team: props.team,
    onVerify: props.onVerify,
    current: entry.status === 'declined' ? undefined : entry.volunteer?.userId,
  });
  const title =
    canAssign && !restriction && entry.status === 'open'
      ? t('assign_position', { name: entry.name })
      : entry.name;
  const times = dutyTimes(chronological(plan.times), {
    ...entry,
    teamCalls: props.team.teamCalls,
  }).map((slot) =>
    [slot.kind !== 'service' && t(slot.kind), slotClock(slot, plan.date), slot.label]
      .filter(Boolean)
      .join(' · '),
  );
  const scope = [positionGroup(entry.group) ?? t('ungrouped'), entry.seat, times.join(', ')]
    .filter(Boolean)
    .join(' · ');
  const close = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      props.onClose();
    }
  };
  const content = (
    <>
      <div className="flex min-w-0 items-start justify-between gap-2 py-2">
        <div className="grid max-h-[30dvh] min-w-0 gap-1 overflow-y-auto">
          {props.modal ? (
            <>
              <DialogTitle>{title}</DialogTitle>
              <DialogDescription>{scope}</DialogDescription>
            </>
          ) : (
            <>
              <h3 ref={focusHeading} tabIndex={-1} className="text-heading-3 text-heading">
                {title}
              </h3>
              <p>{scope}</p>
            </>
          )}
        </div>
        <Button size="icon" variant="ghost" aria-label={t('close')} onClick={props.onClose}>
          <XIcon aria-hidden="true" />
        </Button>
      </div>
      <PositionActions {...props} picker={picker} />
    </>
  );
  if (props.modal) {
    return (
      <Dialog
        open
        onOpenChange={(open) => {
          if (!open) {
            props.onClose();
          }
        }}
      >
        <DialogContent
          data-private=""
          className="h-dvh max-h-dvh grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden rounded-none py-0 sm:max-w-none sm:rounded-none"
        >
          {content}
        </DialogContent>
      </Dialog>
    );
  }
  return (
    <aside
      aria-label={title}
      className="sticky top-0 grid w-1/3 min-w-72 grid-rows-[auto_minmax(0,1fr)_auto] gap-3 self-start border-s border-border px-4 text-body-sm print:hidden"
      ref={(panel: HTMLElement) => {
        const stopFitting = fitPanel(panel);
        panel.addEventListener('keydown', close);
        return () => {
          stopFitting();
          panel.removeEventListener('keydown', close);
        };
      }}
    >
      {content}
    </aside>
  );
}

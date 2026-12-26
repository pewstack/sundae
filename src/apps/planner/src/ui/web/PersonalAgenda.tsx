import { Alert } from '@sundae/design-system/components/alert';
import { Badge } from '@sundae/design-system/components/badge';
import { Button } from '@sundae/design-system/components/button';
import { Empty } from '@sundae/design-system/components/empty';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import {
  ArrowRightIcon,
  CalendarDaysIcon,
  CheckIcon,
  ChevronRightIcon,
  UsersIcon,
} from 'lucide-react';
import { useId, useState } from 'react';
import { useFormatter, useTranslations } from 'use-intl';
import type {
  Duty,
  Opportunity,
  PersonalSchedule,
  PlannerView,
  ScheduleAction,
} from '../../contracts';
import { dateAtOffset } from '../../Schedule';
import { DutyStatus, PublishedOrders } from './AssignmentDetail';
import { DutyContext, DutyDate, dutyDate, dutyName, DutyTimeline } from './DutyTimes';
import { Pages } from './Pagination';
import { useScheduleChange, WarningLabels } from './TeamControls';

function Reminder(props: { duty: Duty }) {
  const { duty } = props;
  const t = useTranslations('Planner');
  const format = useFormatter();
  if (!duty.remindedAt) {
    return null;
  }
  return (
    <p className="text-caption text-primary">
      {t('reminder')} ·{' '}
      {format.dateTime(new Date(duty.remindedAt), {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: duty.timezone,
      })}
    </p>
  );
}

function Invitation(props: {
  churchName: string;
  entry: Duty | Opportunity;
  onChange: ScheduleAction;
  onPlan: (view: PlannerView) => void;
}) {
  const t = useTranslations('Planner');
  const { entry } = props;
  const description = useId();
  const [reason, setReason] = useState('');
  const { busy, error, submit } = useScheduleChange(props.onChange);
  const offer = 'offerId' in entry;
  const signup = offer && !entry.substitute;
  const blocked = offer ? entry.blocked : entry.ineligible;

  function respond(response: 'accepted' | 'declined') {
    if ('offerId' in entry) {
      const { id, positionId, version, offerId } = entry;
      const target = { id, positionId, version, offerId };
      void submit(
        entry.substitute
          ? { ...target, type: 'answerSubstitute', response }
          : { ...target, type: 'signup' },
      );
      return;
    }
    void submit({
      type: 'respond',
      response,
      id: entry.id,
      requestId: entry.requestId,
      ...(response === 'declined' && reason.trim() && { reason: reason.trim() }),
    });
  }

  return (
    <li className="grid min-w-0 gap-3 rounded-lg border border-border p-3 @sm:p-4">
      <div id={description}>
        <div className="flex flex-wrap items-center justify-between gap-1 text-body-md">
          <DutyDate date={dutyDate(entry)} />
          {offer && entry.substitute && (
            <Badge variant="warning">
              <UsersIcon aria-hidden="true" />
              {t('cover_request')}
            </Badge>
          )}
        </div>
        <h3 className="my-1 text-heading-1 text-heading">{dutyName(entry)}</h3>
        <DutyContext duty={entry} churchName={props.churchName} />
      </div>
      <DutyTimeline duty={entry} />
      {!offer && (
        <>
          <Reminder duty={entry} />
          <div className="flex flex-wrap gap-1 empty:hidden">
            <WarningLabels warnings={entry} />
          </div>
        </>
      )}
      {blocked && <Alert variant="warning">{t('cannot_accept')}</Alert>}
      <div className="grid gap-1">
        {!offer && (
          <details
            onToggle={(event) => {
              if (!event.currentTarget.open) {
                setReason('');
              }
            }}
          >
            <summary className="min-h-control cursor-pointer content-center text-label text-primary">
              {t('add_reason')}
            </summary>
            <Field label={t('decline_reason')} className="mb-2">
              <Input
                maxLength={500}
                value={reason}
                onChange={(event) => {
                  setReason(event.target.value);
                }}
              />
            </Field>
          </details>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            className="min-h-11 flex-1 text-button-lg"
            disabled={busy || blocked}
            aria-describedby={description}
            onClick={() => {
              respond('accepted');
            }}
          >
            <CheckIcon aria-hidden="true" />
            {t(signup ? 'sign_up' : 'accept')}
          </Button>
          {!signup && (
            <Button
              variant="outline"
              className="min-h-11 flex-1 border-primary text-button-lg text-primary"
              aria-describedby={description}
              disabled={busy}
              onClick={() => {
                respond('declined');
              }}
            >
              {t('decline')}
            </Button>
          )}
        </div>
        {!offer && <PublishedOrders compact duty={entry} onPlan={props.onPlan} />}
      </div>
      {error && <Alert variant="destructive">{t(error)}</Alert>}
    </li>
  );
}

type SelectDuty = (duty: Duty, trigger: HTMLButtonElement) => void;

function Commitment(props: { duty: Duty; onSelect: SelectDuty }) {
  const { duty } = props;
  const t = useTranslations('Planner');
  const [first] = duty.times;
  const date = dateAtOffset(duty.date, first?.dayOffset ?? 0);
  return (
    <li>
      <Button
        variant="outline"
        className="w-full justify-between gap-2 rounded-lg py-2.5 text-start"
        onClick={(event) => {
          props.onSelect(duty, event.currentTarget);
        }}
      >
        <span className="grid min-w-0 gap-0.5">
          <DutyDate date={date} />
          <span className="font-normal text-subtle-foreground">
            {[dutyName(duty), first && first.kind !== 'service' && t(first.kind), first?.time]
              .filter(Boolean)
              .join(' · ')}
          </span>
          {duty.pendingSubstitute && <span className="text-caption">{t('seeking_cover')}</span>}
        </span>
        <span className="ms-auto flex max-w-[45%] shrink-0 flex-wrap justify-end gap-1">
          <DutyStatus duty={duty} />
        </span>
        <ChevronRightIcon aria-hidden="true" className="text-primary" />
      </Button>
    </li>
  );
}

export function PersonalAgenda(props: {
  churchName: string;
  personal: PersonalSchedule;
  onChange: ScheduleAction;
  onPage?: (page: number) => void;
  onPlan: (view: PlannerView) => void;
  onSelect: SelectDuty;
  onCombined?: (combined: boolean) => void;
}) {
  const t = useTranslations('Planner');
  const { personal, churchName, onChange, onPlan } = props;
  const offers = personal.opportunities ?? [];
  const replies = [
    ...personal.duties.filter((duty) => duty.status === 'pending' && !duty.cancelled),
    ...offers.filter((offer) => offer.substitute),
  ].toSorted((a, b) => (a.times[0]?.start ?? Infinity) - (b.times[0]?.start ?? Infinity));
  const upcoming = personal.duties.filter((duty) => duty.status === 'accepted' && !duty.cancelled);
  const inactive = personal.duties.filter((duty) => duty.cancelled || duty.status === 'declined');
  const openings = offers.filter((offer) => !offer.substitute);
  const empty = !personal.duties.length && !replies.length;
  const emptyTitle = useId();
  const [browse, setBrowse] = useState(false);

  function invitations(entries: (Duty | Opportunity)[]) {
    return (
      <ul className="grid min-w-0 gap-3">
        {entries.map((entry) => (
          <Invitation
            key={'offerId' in entry ? entry.offerId : entry.requestId}
            entry={entry}
            churchName={churchName}
            onChange={onChange}
            onPlan={onPlan}
          />
        ))}
      </ul>
    );
  }

  return (
    <div className="grid min-w-0 gap-4">
      {replies.length > 0 && (
        <section className="grid min-w-0 gap-3 border-b border-border pb-4">
          <h2 className="flex items-center gap-2 text-heading-2 text-heading">
            <span className="size-2.5 shrink-0 rounded-full bg-warning" />
            {t('needs_reply')}
          </h2>
          {invitations(replies)}
        </section>
      )}
      {[
        { title: t('upcoming'), duties: upcoming },
        { title: t('past_replies'), duties: inactive },
      ].map(({ title, duties }) =>
        duties.length > 0 ? (
          <section key={title} className="grid gap-3">
            <h2 className="text-heading-2 text-heading">{title}</h2>
            <ul className="grid gap-2" aria-live="polite">
              {duties.map((duty) => (
                <Commitment key={duty.requestId} duty={duty} onSelect={props.onSelect} />
              ))}
            </ul>
          </section>
        ) : null,
      )}
      {props.onPage && (
        <Pages page={personal.page} hasNext={personal.hasNext} onPage={props.onPage} />
      )}
      <section className="grid min-w-0 gap-3" aria-labelledby={empty ? emptyTitle : undefined}>
        {empty && (
          <h2 id={emptyTitle} className="flex items-center gap-2 text-heading-2 text-heading">
            <CalendarDaysIcon aria-hidden="true" className="size-5 shrink-0 text-primary" />
            {t('no_requests')}
          </h2>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={empty ? 'default' : 'link'}
            className={empty ? 'text-button-lg' : 'px-0 text-button-lg'}
            aria-expanded={browse}
            onClick={() => {
              setBrowse(!browse);
            }}
          >
            {t('browse_positions')}
            <ArrowRightIcon aria-hidden="true" className={browse ? 'rotate-90' : undefined} />
          </Button>
          {props.onCombined && (
            <Button variant="ghost" onClick={() => props.onCombined?.(true)}>
              {t('all_churches')}
            </Button>
          )}
        </div>
      </section>
      {browse && (
        <section className="grid gap-2">
          <h2 className="text-heading-3 text-heading">{t('signup_sheet')}</h2>
          {openings.length ? (
            <>
              <p className="text-subtle-foreground">{t('signup_hint')}</p>
              {invitations(openings)}
            </>
          ) : (
            <Empty>{t('no_signups')}</Empty>
          )}
        </section>
      )}
    </div>
  );
}

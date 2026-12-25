import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
import { Empty } from '@sundae/design-system/components/empty';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { WorkspaceColumns, WorkspacePageHeader } from '@sundae/design-system/components/workspace';
import { CalendarDaysIcon, CheckIcon, ChevronRightIcon, RefreshCwIcon, XIcon } from 'lucide-react';
import { useId, useState } from 'react';
import { useFormatter, useTranslations } from 'use-intl';
import type {
  PlannerResult,
  CombinedEntry,
  CalendarAction,
  CommunicationActions,
  Communications,
  PersonalSchedule,
  PlannerView,
  ScheduleAction,
  Opportunity,
  SubstituteAction,
  Opening,
  OpeningPage,
  OpeningsView,
  Duty,
} from '../../contracts';
import { dateAtOffset, slotClock } from '../../Schedule';
import { positionGroup, slotMinutes } from '../../Volunteers';
import { BlockEditor, Blocks, ServingSettings } from './AvailabilityPanel';
import { CalendarSubscription } from './CalendarSubscription';
import { CommunicationPanel } from './CommunicationPanel';
import { MonthNavigation, Pages } from './Pagination';
import { Substitutes } from './Substitutes';
import { PositionStatus, useScheduleChange } from './TeamControls';

type OpenPlan = (view: PlannerView) => void;

function DateLabel(props: { date: string; id?: string }) {
  const format = useFormatter();
  return (
    <time id={props.id} dateTime={props.date} className="text-label text-primary">
      {format.dateTime(new Date(props.date), {
        timeZone: 'UTC',
        dateStyle: 'full',
      })}
    </time>
  );
}

function Availability(props: {
  dates: string[];
  data: PersonalSchedule['availability'];
  onChange: ScheduleAction;
}) {
  const t = useTranslations('Planner');
  const { busy, error, submit } = useScheduleChange(props.onChange);
  const [date, setDate] = useState('');
  return (
    <section className="grid min-w-0 content-start gap-2">
      <h2 className="text-heading-3 text-heading">{t('unavailable_dates')}</h2>
      <p className="text-body-sm text-subtle-foreground">{t('availability_hint')}</p>
      <form
        className="flex min-w-0 flex-wrap items-end gap-2"
        onSubmit={async (event) => {
          event.preventDefault();
          if (await submit({ type: 'availability', date, unavailable: true })) {
            setDate('');
          }
        }}
      >
        <Field label={t('date')} className="min-w-0">
          <Input
            type="date"
            required
            value={date}
            onChange={(event) => {
              setDate(event.target.value);
            }}
          />
        </Field>
        <Button
          type="submit"
          variant="outline"
          loading={busy}
          disabled={!date || props.dates.includes(date)}
        >
          {t('add_date')}
        </Button>
      </form>
      {error && <Alert variant="destructive">{t(error)}</Alert>}
      <ul className="divide-y divide-border" aria-live="polite">
        {props.dates.map((day) => (
          <li key={day} className="flex items-center justify-between gap-2 py-1">
            <DateLabel date={day} />
            {props.data && <BlockEditor date={day} data={props.data} onChange={props.onChange} />}
            <Button
              variant="ghost"
              size="icon"
              aria-label={t('remove_date', { date: day })}
              disabled={busy}
              onClick={() => {
                void submit({
                  type: 'availability',
                  date: day,
                  unavailable: false,
                });
              }}
            >
              <XIcon aria-hidden="true" />
            </Button>
          </li>
        ))}
      </ul>
      {props.data && <Blocks data={props.data} onChange={props.onChange} />}
    </section>
  );
}

function EmailVerification(props: { onVerifyEmail: () => Promise<boolean> }) {
  const t = useTranslations('Planner');
  const [status, setStatus] = useState<'sending' | 'sent' | 'failed'>();
  return (
    <section className="grid min-w-0 justify-items-start gap-2 border-t border-border pt-4">
      <h2 className="text-heading-3 text-heading">{t('email_notifications')}</h2>
      <p className="text-body-sm text-subtle-foreground">{t('verification_hint')}</p>
      {status === 'sent' ? (
        <output className="text-body-sm text-primary">{t('verification_sent')}</output>
      ) : (
        <Button
          variant="outline"
          loading={status === 'sending'}
          onClick={async () => {
            setStatus('sending');
            const sent = await props.onVerifyEmail().catch(() => false);
            setStatus(sent ? 'sent' : 'failed');
          }}
        >
          {t('send_verification')}
        </Button>
      )}
      {status === 'failed' && <Alert variant="destructive">{t('verification_failed')}</Alert>}
    </section>
  );
}

function DutyDetails(props: { duty: Duty | Opportunity }) {
  const t = useTranslations('Planner');
  const { duty } = props;
  return (
    <>
      <p className="text-body-sm text-subtle-foreground">
        {[duty.venue, duty.timezone.replaceAll('_', ' ')].filter(Boolean).join(' · ')}
      </p>
      <ul>
        {duty.times.map((slot) => {
          const day = dateAtOffset(duty.date, slot.dayOffset);
          return (
            <li key={slot.id} className="flex flex-wrap gap-x-2 py-0.5 text-body-sm">
              <time
                dateTime={`${day}T${slot.time}`}
                data-numeric
                className="font-semibold text-primary"
              >
                {slot.time}
              </time>
              {t(slot.kind)} · {t('minutes', { count: slotMinutes(slot) })}
              {slot.dayOffset !== 0 && <DateLabel date={day} />}
            </li>
          );
        })}
      </ul>
    </>
  );
}

function SignupRow(props: { offer: Opportunity; onChange: ScheduleAction }) {
  const t = useTranslations('Planner');
  const { offer } = props;
  const { id, version, positionId, offerId, substitute } = offer;
  const target = { id, version, positionId, offerId };
  const { busy, error, submit } = useScheduleChange(props.onChange);
  const title = useId();
  return (
    <li className="grid min-w-0 gap-2 py-4">
      <div id={title}>
        <DateLabel date={offer.date} />
        <h3 className="text-heading-3 text-heading">
          {[positionGroup(offer.group), offer.name, offer.seat].filter(Boolean).join(' · ')}
        </h3>
      </div>
      <DutyDetails duty={offer} />
      {offer.blocked && <Alert variant="warning">{t('cannot_accept')}</Alert>}
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={busy || offer.blocked}
          aria-describedby={title}
          onClick={() => {
            void submit(
              substitute
                ? { ...target, type: 'answerSubstitute', response: 'accepted' }
                : { ...target, type: 'signup' },
            );
          }}
        >
          {t(substitute ? 'confirm_cover' : 'sign_up')}
        </Button>
        {substitute && (
          <Button
            variant="outline"
            disabled={busy}
            aria-describedby={title}
            onClick={() => {
              void submit({ ...target, type: 'answerSubstitute', response: 'declined' });
            }}
          >
            {t('decline')}
          </Button>
        )}
      </div>
      {error && <Alert variant="destructive">{t(error)}</Alert>}
    </li>
  );
}

function SignupSheet(props: { offers?: Opportunity[]; onChange: ScheduleAction }) {
  const t = useTranslations('Planner');
  const offers = props.offers ?? [];
  return [true, false].map((substitute) => {
    const rows = offers.filter((offer) => offer.substitute === substitute);
    return rows.length ? (
      <section key={String(substitute)} className="mb-4 border-b border-border">
        <h2 className="text-heading-3 text-heading">
          {t(substitute ? 'cover_requests' : 'signup_sheet')}
        </h2>
        <p className="text-body-sm text-subtle-foreground">{t('signup_hint')}</p>
        <ul className="max-h-96 divide-y divide-border overflow-auto">
          {rows.map((offer) => (
            <SignupRow key={offer.offerId} offer={offer} onChange={props.onChange} />
          ))}
        </ul>
      </section>
    ) : null;
  });
}

function Reminder(props: { duty: Duty }) {
  const { duty } = props;
  const t = useTranslations('Planner');
  const format = useFormatter();
  if (!duty.remindedAt || duty.status !== 'pending' || duty.cancelled) {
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

function RequestRow(props: {
  onSubstitutes?: SubstituteAction;
  duty: Duty;
  onChange: ScheduleAction;
  onPlan: OpenPlan;
}) {
  const t = useTranslations('Planner');
  const { duty } = props;
  const dateId = useId();
  const roleId = useId();
  const accepted = !duty.cancelled && duty.status === 'accepted';
  const [reason, setReason] = useState('');
  const note = reason.trim() ? { reason: reason.trim() } : {};
  const [withdraw, setWithdraw] = useState(false);
  const save = useScheduleChange(props.onChange);
  const { busy, error, submit } = save;
  const target = { id: duty.id, requestId: duty.requestId };
  return (
    <li className="grid min-w-0 gap-2 py-4">
      <DateLabel id={dateId} date={duty.date} />
      <div className="flex flex-wrap items-center gap-2" aria-live="polite">
        <h3 id={roleId} className="text-heading-3 text-heading">
          {[positionGroup(duty.group), duty.name, duty.seat].filter(Boolean).join(' · ')}
        </h3>
        {duty.cancelled ? (
          <Alert variant="warning">{t('cancelled')}</Alert>
        ) : (
          <PositionStatus entry={duty} />
        )}
      </div>
      <DutyDetails duty={duty} />
      <Reminder duty={duty} />
      {accepted && (
        <Substitutes
          key={duty.pendingSubstitute ?? duty.requestId}
          onSubstitutes={props.onSubstitutes}
          duty={duty}
          save={save}
        />
      )}
      {!duty.cancelled && (duty.status === 'pending' || withdraw) && (
        <Field label={t('decline_reason')}>
          <Input
            maxLength={500}
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
            }}
          />
        </Field>
      )}
      <div className="flex flex-wrap gap-2">
        {accepted && (
          <>
            <Button
              variant="destructive-ghost"
              aria-describedby={`${roleId} ${dateId}`}
              disabled={busy}
              onClick={() => {
                if (withdraw) {
                  void submit({
                    ...target,
                    type: 'withdraw',
                    ...note,
                  });
                } else {
                  setWithdraw(true);
                }
              }}
            >
              {t(withdraw ? 'confirm_withdraw' : 'withdraw_acceptance')}
            </Button>
            {withdraw && (
              <Button
                variant="outline"
                onClick={() => {
                  setWithdraw(false);
                }}
              >
                {t('cancel_edit')}
              </Button>
            )}
          </>
        )}
        {!duty.cancelled && duty.status === 'pending' && (
          <>
            {duty.ineligible && <Alert variant="warning">{t('cannot_accept')}</Alert>}
            <Button
              aria-describedby={`${roleId} ${dateId}`}
              disabled={busy || duty.ineligible}
              onClick={() => {
                void submit({
                  ...target,
                  type: 'respond',
                  response: 'accepted',
                });
              }}
            >
              <CheckIcon aria-hidden="true" />
              {t('accept')}
            </Button>
            <Button
              variant="outline"
              aria-describedby={`${roleId} ${dateId}`}
              disabled={busy}
              onClick={() => {
                void submit({
                  ...target,
                  type: 'respond',
                  response: 'declined',
                  ...note,
                });
              }}
            >
              <XIcon aria-hidden="true" />
              {t('decline')}
            </Button>
          </>
        )}
        {duty.published && (
          <Button
            variant="link"
            onClick={() => {
              props.onPlan({
                tab: 'upcoming',
                page: 0,
                plan: duty.id,
                serviceId: duty.serviceId ?? undefined,
                published: true,
              });
            }}
          >
            {t('view_published')}
          </Button>
        )}
      </div>
      {error && <Alert variant="destructive">{t(error)}</Alert>}
    </li>
  );
}

function Openings(props: { entries: Opening[]; onPlan: OpenPlan }) {
  const t = useTranslations('Planner');
  if (!props.entries.length) {
    return (
      <Empty className="py-12">
        <CheckIcon aria-hidden="true" />
        {t('no_openings')}
      </Empty>
    );
  }
  return (
    <ul className="divide-y divide-border">
      {props.entries.map(({ planId, position, date, time, service, calls }) => (
        <li key={position.id}>
          <Button
            variant="ghost"
            className="w-full justify-between px-2 py-3 text-start"
            onClick={() => {
              props.onPlan({
                tab: 'upcoming',
                page: 0,
                plan: planId,
                panel: 'teams',
                positionId: position.id,
                serviceId: position.serviceId ?? undefined,
              });
            }}
          >
            <span className="grid min-w-0 gap-1">
              <DateLabel date={date} />
              <span className="text-body-sm">
                {[
                  service,
                  time,
                  ...(calls ?? []).map((slot) => `${t(slot.kind)} ${slotClock(slot, date)}`),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
              <span className="flex flex-wrap items-center gap-2 text-heading-4">
                {[positionGroup(position.group), position.name, position.seat]
                  .filter(Boolean)
                  .join(' · ')}
                <PositionStatus entry={position} />
              </span>
              {position.volunteer?.name}
            </span>
            <ChevronRightIcon aria-hidden="true" />
          </Button>
        </li>
      ))}
    </ul>
  );
}

function CombinedAgenda(props: { entries: CombinedEntry[] }) {
  const format = useFormatter();
  const t = useTranslations('Planner');
  return (
    <section className="grid gap-2">
      <h2 className="text-heading-3 text-heading">{t('all_churches')}</h2>
      <p className="text-body-sm text-subtle-foreground">{t('combined_hint')}</p>
      {!props.entries.length && <Empty>{t('no_requests')}</Empty>}
      <ul className="divide-y divide-border">
        {props.entries.map((row, index) => {
          const local = (instant: number) =>
            format.dateTime(new Date(instant), {
              timeZone: row.timezone,
              dateStyle: 'medium',
              timeStyle: 'short',
            });
          return (
            <li key={index} className="grid gap-1 py-3">
              <h3 className="text-heading-4">
                {row.church} · {row.role}
              </h3>
              <p>
                {local(row.start)} – {local(row.end)} · {row.timezone.replaceAll('_', ' ')}
              </p>
              <div className="flex flex-wrap items-center gap-2 text-body-sm">
                {t(row.kind)}
                <PositionStatus
                  entry={{ status: row.status, overlap: row.overlap, unavailable: false }}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function ScheduleWorkspace(props: {
  onCombined?: (combined: boolean) => void;
  churchName: string;
  personal?: PersonalSchedule;
  onPersonalPage?: (page: number) => void;
  accountKey?: string;
  onCalendar?: CalendarAction;
  onSubstitutes?: SubstituteAction;
  communications?: Communications | null;
  communication?: CommunicationActions;
  onPush?: (enable: boolean) => Promise<PlannerResult>;
  onVerifyEmail?: () => Promise<boolean>;
  openings?: OpeningPage;
  onOpenings?: (view: OpeningsView) => void;
  onChange?: ScheduleAction;
  onRefresh: () => void;
  onPlan: OpenPlan;
}) {
  const t = useTranslations('Planner');
  const { personal, onChange, openings, onOpenings } = props;
  return (
    <div data-private="" className="wrap-anywhere">
      <WorkspacePageHeader
        heading={t(personal ? 'my_schedule' : 'openings')}
        metadata={props.churchName}
        actions={
          <Button variant="ghost" size="icon" aria-label={t('refresh')} onClick={props.onRefresh}>
            <RefreshCwIcon aria-hidden="true" />
          </Button>
        }
      />
      {openings && onOpenings && (
        <section className="max-w-3xl">
          <MonthNavigation
            month={openings.month}
            onChange={(month) => {
              onOpenings({ month, page: 0 });
            }}
          />
          <Openings entries={openings.rows} onPlan={props.onPlan} />
          <Pages
            page={openings.page}
            hasNext={openings.hasNext}
            onPage={(page) => {
              onOpenings({ month: openings.month, page });
            }}
          />
        </section>
      )}
      {personal && props.onCombined && (
        <Button
          variant="outline"
          className="mb-4"
          onClick={() => props.onCombined?.(!personal.combined)}
        >
          {t(personal.combined ? 'this_church' : 'all_churches')}
        </Button>
      )}
      {personal?.combined && (
        <>
          <CombinedAgenda entries={personal.combined} />
          {props.onPersonalPage && (
            <Pages page={personal.page} hasNext={personal.hasNext} onPage={props.onPersonalPage} />
          )}
        </>
      )}
      {personal && !personal.combined && onChange && (
        <WorkspaceColumns className="@2xl:grid-cols-[minmax(0,1.3fr)_minmax(16rem,0.7fr)]">
          <section className="min-w-0 @2xl:border-e @2xl:border-border @2xl:pe-4">
            <SignupSheet offers={personal.opportunities} onChange={onChange} />
            <h2 className="text-heading-3 text-heading">{t('upcoming')}</h2>
            {personal.duties.length ? (
              <ul className="divide-y divide-border">
                {personal.duties.map((duty) => (
                  <RequestRow
                    key={`${duty.requestId}-${duty.status}`}
                    onSubstitutes={props.onSubstitutes}
                    duty={duty}
                    onChange={onChange}
                    onPlan={props.onPlan}
                  />
                ))}
              </ul>
            ) : (
              <Empty className="py-8">
                <CalendarDaysIcon aria-hidden="true" />
                {t('no_requests')}
              </Empty>
            )}
            {props.onPersonalPage && (
              <Pages
                page={personal.page}
                hasNext={personal.hasNext}
                onPage={props.onPersonalPage}
              />
            )}
          </section>
          <div key={props.accountKey} className="grid min-w-0 content-start gap-5">
            {props.communications && props.communication && (
              <CommunicationPanel
                actions={props.communication}
                data={props.communications}
                onPlan={props.onPlan}
                onPush={props.onPush}
              />
            )}
            <Availability data={personal.availability} dates={personal.dates} onChange={onChange} />
            {personal.availability && (
              <ServingSettings data={personal.availability} onChange={onChange} />
            )}
            {props.onVerifyEmail && <EmailVerification onVerifyEmail={props.onVerifyEmail} />}
            {props.onCalendar && (
              <CalendarSubscription
                generation={personal.calendarGeneration}
                onCalendar={props.onCalendar}
              />
            )}
          </div>
        </WorkspaceColumns>
      )}
    </div>
  );
}

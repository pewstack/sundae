import { Alert } from '@sundae/design-system/components/alert';
import { Button } from '@sundae/design-system/components/button';
import { Empty } from '@sundae/design-system/components/empty';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@sundae/design-system/components/tabs';
import { WorkspaceColumns, WorkspacePageHeader } from '@sundae/design-system/components/workspace';
import { CheckIcon, ChevronRightIcon, RefreshCwIcon, XIcon } from 'lucide-react';
import { useRef, useState } from 'react';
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
  SubstituteAction,
  Opening,
  OpeningPage,
  OpeningsView,
} from '../../contracts';
import { slotClock } from '../../Schedule';
import { positionGroup } from '../../Volunteers';
import { AssignmentDetail } from './AssignmentDetail';
import { BlockEditor, Blocks, ServingSettings } from './AvailabilityPanel';
import { CalendarSubscription } from './CalendarSubscription';
import { CommunicationPanel, NotificationSettings } from './CommunicationPanel';
import { MonthNavigation, Pages } from './Pagination';
import { PersonalAgenda } from './PersonalAgenda';
import { PositionStatus, useScheduleChange } from './TeamControls';

type OpenPlan = (view: PlannerView) => void;

function DateLabel(props: { date: string }) {
  const format = useFormatter();
  return (
    <time dateTime={props.date} className="text-label text-primary">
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
    <section className="grid min-w-0 justify-items-start gap-2">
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

type ScheduleWorkspaceProps = {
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
};

function PersonalTabs(
  props: ScheduleWorkspaceProps & {
    personal: PersonalSchedule;
    onChange: ScheduleAction;
    onSelect: React.ComponentProps<typeof PersonalAgenda>['onSelect'];
  },
) {
  const t = useTranslations('Planner');
  const { personal, onChange } = props;
  const messaging = props.communications &&
    props.communication && {
      data: props.communications,
      actions: props.communication,
    };
  return (
    <Tabs defaultValue="schedule" className="gap-0">
      <TabsList aria-label={t('my_schedule')} className="gap-x-6 px-1">
        <TabsTrigger value="schedule" className="text-heading-3">
          {t('schedule')}
        </TabsTrigger>
        <TabsTrigger value="availability" className="text-heading-3">
          {t('availability_tab')}
        </TabsTrigger>
      </TabsList>
      <TabsContent value="schedule" forceMount className="data-[state=inactive]:hidden">
        <WorkspaceColumns className="pt-4 @2xl:grid-cols-[minmax(0,1.3fr)_minmax(16rem,0.7fr)]">
          <PersonalAgenda
            churchName={props.churchName}
            personal={personal}
            onPage={props.onPersonalPage}
            onCombined={props.onCombined}
            onChange={onChange}
            onPlan={props.onPlan}
            onSelect={props.onSelect}
          />
          {messaging && <CommunicationPanel {...messaging} onPlan={props.onPlan} />}
          {(Boolean(messaging) || Boolean(props.onVerifyEmail)) && (
            <div className="grid min-w-0 gap-4 border-t border-border pt-4 text-body-sm @2xl:col-start-1">
              {messaging && (
                <details>
                  <summary className="min-h-control cursor-pointer content-center text-heading-3 text-primary">
                    {t('notification_preferences')}
                  </summary>
                  <NotificationSettings {...messaging} onPush={props.onPush} />
                </details>
              )}
              {props.onVerifyEmail && <EmailVerification onVerifyEmail={props.onVerifyEmail} />}
            </div>
          )}
          {props.onCalendar && (
            <CalendarSubscription
              generation={personal.calendarGeneration}
              onCalendar={props.onCalendar}
            />
          )}
        </WorkspaceColumns>
      </TabsContent>
      <TabsContent value="availability">
        <WorkspaceColumns className="pt-4">
          <Availability data={personal.availability} dates={personal.dates} onChange={onChange} />
          {personal.availability && (
            <ServingSettings data={personal.availability} onChange={onChange} />
          )}
        </WorkspaceColumns>
      </TabsContent>
    </Tabs>
  );
}

export function ScheduleWorkspace(props: ScheduleWorkspaceProps) {
  const t = useTranslations('Planner');
  const { personal, onChange, openings, onOpenings } = props;
  const [selected, setSelected] = useState<string>();
  const trigger = useRef<HTMLButtonElement>(null);
  const detail = personal?.duties.find(
    (duty) => duty.requestId === selected && (duty.status !== 'pending' || duty.cancelled),
  );
  return (
    <div data-private="" className="wrap-anywhere">
      {detail && onChange && (
        <AssignmentDetail
          key={detail.requestId}
          duty={detail}
          churchName={props.churchName}
          onSubstitutes={props.onSubstitutes}
          onChange={onChange}
          onPlan={props.onPlan}
          onBack={() => {
            setSelected(undefined);
            requestAnimationFrame(() => trigger.current?.focus());
          }}
        />
      )}
      <div hidden={Boolean(detail)}>
        <WorkspacePageHeader
          className={personal ? 'border-0 pb-1 [&_h1]:text-3xl' : undefined}
          heading={t(personal ? 'my_schedule' : 'openings')}
          metadata={personal && !personal.combined ? undefined : props.churchName}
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
        {personal?.combined && props.onCombined && (
          <Button variant="outline" className="my-4" onClick={() => props.onCombined?.(false)}>
            {t('this_church')}
          </Button>
        )}
        {personal?.combined && (
          <>
            <CombinedAgenda entries={personal.combined} />
            {props.onPersonalPage && (
              <Pages
                page={personal.page}
                hasNext={personal.hasNext}
                onPage={props.onPersonalPage}
              />
            )}
          </>
        )}
        {personal && !personal.combined && onChange && (
          <PersonalTabs
            key={props.accountKey}
            {...props}
            personal={personal}
            onChange={onChange}
            onSelect={(duty, button) => {
              trigger.current = button;
              setSelected(duty.requestId);
            }}
          />
        )}
      </div>
    </div>
  );
}

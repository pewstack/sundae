import { Alert } from '@sundae/design-system/components/alert';
import { Badge } from '@sundae/design-system/components/badge';
import { Button } from '@sundae/design-system/components/button';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { ArrowRightIcon, ChevronLeftIcon, CircleXIcon, MusicIcon, ListIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import type { Duty, PlannerView, ScheduleAction, SubstituteAction } from '../../contracts';
import { slotClock } from '../../Schedule';
import { Arrival, DutyContext, DutyDate, dutyDate, dutyName, DutyTimeline } from './DutyTimes';
import { useSummary } from './PublicationTools';
import { SeriesArt } from './SeriesArt';
import { Substitutes } from './Substitutes';
import { PositionStatus, useScheduleChange } from './TeamControls';

export function DutyStatus(props: { duty: Duty }) {
  const t = useTranslations('Planner');
  return props.duty.cancelled ? (
    <Badge variant="warning">
      <CircleXIcon aria-hidden="true" />
      {t('cancelled')}
    </Badge>
  ) : (
    <PositionStatus entry={props.duty} />
  );
}

export function PublishedOrders(props: {
  duty: Duty;
  onPlan: (view: PlannerView) => void;
  compact?: boolean;
}) {
  const t = useTranslations('Planner');
  const { duty } = props;
  const services = duty.times.filter((slot) => slot.kind === 'service');
  const published = services.filter((slot) => duty.publication?.serviceIds.includes(slot.id));
  return published.map((service) => (
    <Button
      key={service.id}
      variant={props.compact ? 'link' : 'default'}
      className={props.compact ? 'w-full' : 'min-h-11 w-full text-button-lg'}
      onClick={() => {
        props.onPlan({
          plan: duty.id,
          serviceId: service.id,
          published: true,
          panel: 'order',
          tab: 'upcoming',
          page: 0,
        });
      }}
    >
      {t('open_published_order')}
      {services.length > 1 && ` · ${slotClock(service, duty.date)}`}
      <ArrowRightIcon aria-hidden="true" />
    </Button>
  ));
}

function LatestChanges(props: { duty: Duty }) {
  const t = useTranslations('Planner');
  const changes = props.duty.publication?.changes ?? [];
  const lines = useSummary(changes);
  if (!lines.length) {
    return null;
  }
  const Icon = changes.some((change) => change.kind === 'key_changed') ? MusicIcon : ListIcon;
  return (
    <section className="flex items-center gap-3 rounded-lg bg-warning-soft p-3 text-warning">
      <Icon aria-hidden="true" className="size-5 shrink-0" />
      <div className="min-w-0 border-s border-current/30 ps-3">
        <h2 className="text-heading-3">{t('latest_changes')}</h2>
        <p className="text-body-sm text-foreground">{lines[0]}</p>
        {lines.length > 1 && (
          <details>
            <summary className="min-h-control cursor-pointer content-center text-label">
              {t('more_changes', { count: lines.length - 1 })}
            </summary>
            <ul className="grid gap-1 text-body-sm text-foreground">
              {lines.slice(1).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </section>
  );
}

function ManageAssignment(props: {
  duty: Duty;
  onSubstitutes?: SubstituteAction;
  onChange: ScheduleAction;
}) {
  const t = useTranslations('Planner');
  const { duty } = props;
  const [reason, setReason] = useState('');
  const [withdraw, setWithdraw] = useState(false);
  const save = useScheduleChange(props.onChange);
  return (
    <div className="grid gap-3">
      <Substitutes
        key={duty.pendingSubstitute ?? duty.requestId}
        onSubstitutes={props.onSubstitutes}
        duty={duty}
        save={save}
      />
      {withdraw && (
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
      <div className="flex flex-wrap justify-center gap-2">
        <Button
          variant="destructive-ghost"
          disabled={save.busy}
          onClick={() => {
            if (withdraw) {
              void save.submit({
                id: duty.id,
                requestId: duty.requestId,
                type: 'withdraw',
                ...(reason.trim() && { reason: reason.trim() }),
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
            disabled={save.busy}
            onClick={() => {
              setWithdraw(false);
              setReason('');
            }}
          >
            {t('cancel_edit')}
          </Button>
        )}
      </div>
      {save.error && <Alert variant="destructive">{t(save.error)}</Alert>}
    </div>
  );
}

function focusBack(button: HTMLButtonElement | null) {
  button?.focus();
}

export function AssignmentDetail(props: {
  duty: Duty;
  churchName: string;
  onSubstitutes?: SubstituteAction;
  onChange: ScheduleAction;
  onPlan: (view: PlannerView) => void;
  onBack: () => void;
}) {
  const t = useTranslations('Planner');
  const { duty } = props;
  return (
    <article className="@container mx-auto grid max-w-xl gap-5 py-3">
      <Button
        ref={focusBack}
        variant="link"
        className="justify-self-start px-0 text-button-lg"
        onClick={props.onBack}
      >
        <ChevronLeftIcon aria-hidden="true" />
        {t('my_schedule')}
      </Button>
      <SeriesArt fallback className="aspect-[8/3] w-full rounded-xl" />
      <header className="grid gap-1">
        <div className="mb-1 flex flex-wrap gap-2 [&>span]:px-2.5 [&>span]:py-1 [&>span]:text-button-lg">
          <DutyStatus duty={duty} />
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-heading">{dutyName(duty)}</h1>
        <DutyDate date={dutyDate(duty)} />
        <DutyContext duty={duty} churchName={props.churchName} />
      </header>
      {duty.cancelled || duty.status !== 'accepted' ? (
        <DutyTimeline duty={duty} />
      ) : (
        <Arrival duty={duty} />
      )}
      <PublishedOrders duty={duty} onPlan={props.onPlan} />
      <LatestChanges duty={duty} />
      {!duty.cancelled && duty.status === 'accepted' && (
        <ManageAssignment
          duty={duty}
          onChange={props.onChange}
          onSubstitutes={props.onSubstitutes}
        />
      )}
    </article>
  );
}

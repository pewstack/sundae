import { Alert } from '@sundae/design-system/components/alert';
import { Badge } from '@sundae/design-system/components/badge';
import { Button } from '@sundae/design-system/components/button';
import { Checkbox } from '@sundae/design-system/components/checkbox';
import {
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@sundae/design-system/components/dialog';
import { Label } from '@sundae/design-system/components/label';
import { ArrowRightIcon, ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import { useState } from 'react';
import { useFormatter, useTranslations } from 'use-intl';
import { hasWarnings } from '../../Availability';
import type { ReschedulePosition, RescheduleReview } from '../../contracts';
import { DutyComparison, RescheduleTimes } from './RescheduleTimes';
import { Initials, ResponseBadge, WarningLabels } from './TeamControls';

function outcome(entry: ReschedulePosition, reconfirm: boolean) {
  if (entry.blocked) {
    return 'blocked';
  }
  if (entry.status === 'accepted' && !reconfirm) {
    return 'update';
  }
  if (entry.status === 'pending' || entry.status === 'accepted') {
    return 'request';
  }
  return 'silent';
}

type Outcome = ReturnType<typeof outcome> | 'unchanged';

function PositionList(props: {
  review: RescheduleReview;
  entries: ReschedulePosition[];
  action: Outcome;
}) {
  const t = useTranslations('Planner');
  const { action } = props;
  return (
    <ul className="divide-y divide-border rounded-b-md border border-t-0 border-border">
      {props.entries.map((entry) => (
        <li key={entry.id} className="grid gap-2 px-3 py-2 @2xl:px-4">
          <div className="grid grid-cols-[auto_1fr_auto] items-center gap-x-2 gap-y-1 @2xl:grid-cols-[auto_1.3fr_0.9fr_2fr_1.2fr] @2xl:gap-x-3">
            <div className="row-span-2 @2xl:row-span-1">
              <Initials compact name={entry.volunteer} />
            </div>
            <strong className="text-heading-4">{entry.volunteer || t('unnamed')}</strong>
            <span className="col-start-2 row-start-2 @2xl:col-start-auto @2xl:row-start-auto">
              {entry.name}
            </span>
            <div className="col-span-full @2xl:col-span-1">
              <DutyComparison
                review={props.review}
                entry={entry}
                unchanged={action === 'unchanged'}
              />
            </div>
            <div className="col-start-3 row-span-2 row-start-1 grid max-w-32 justify-items-end gap-1 @2xl:col-start-auto @2xl:row-auto @2xl:max-w-none">
              <ResponseBadge status={entry.status} />
              {action === 'request' && (
                <Badge variant="outline" className="rounded-sm border-primary text-primary">
                  {t('will_request')}
                </Badge>
              )}
              {action === 'update' && <span>{t('keep_confirmation')}</span>}
              {action === 'silent' && (
                <span>{t(entry.status === 'assigned' ? 'stays_private' : 'position_reopens')}</span>
              )}
            </div>
          </div>
          {hasWarnings(entry.existing) && (
            <div className="flex flex-wrap items-center gap-1">
              {t('current_schedule')}
              <WarningLabels warnings={entry.existing} />
            </div>
          )}
          {hasWarnings(entry.proposed) && (
            <div className="flex flex-wrap items-center gap-1">
              {t('proposed_schedule')}
              <WarningLabels warnings={entry.proposed} />
            </div>
          )}
          {entry.substitute && <Alert variant="warning">{t('reschedule_substitute')}</Alert>}
          {entry.blocked && (
            <Alert variant="warning">
              {t(entry.changesPastService ? 'reschedule_past_service' : 'reschedule_blocked')}
            </Alert>
          )}
        </li>
      ))}
    </ul>
  );
}

function ExistingReplies(props: { review: RescheduleReview }) {
  const t = useTranslations('Planner');
  const { unchanged, after } = props.review;
  if (!unchanged.length) {
    return null;
  }
  const only = after.times.find(
    (slot) =>
      slot.kind === 'service' &&
      !slot.dayOffset &&
      unchanged.every((entry) => entry.after.length === 1 && entry.after[0] === slot.id),
  );
  return (
    <details className="group" open={unchanged.some((entry) => entry.substitute)}>
      <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center gap-2 rounded-md bg-accent px-3 py-2 group-open:rounded-b-none">
        <ChevronRightIcon className="size-4 group-open:rotate-90" aria-hidden="true" />
        <strong className="text-heading-4">
          {t(
            unchanged.some((entry) => entry.status === 'pending')
              ? 'keep_invitations'
              : 'keep_replies',
            {
              count: unchanged.length,
            },
          )}
        </strong>
        {unchanged.some((entry) => hasWarnings(entry.proposed)) && (
          <Badge variant="warning">{t('conflicts')}</Badge>
        )}
        <span className="ms-auto">
          {only ? t('only_start', { time: only.time }) : t('no_notices')}
        </span>
      </summary>
      <PositionList review={props.review} entries={unchanged} action="unchanged" />
    </details>
  );
}

function PositionGroups(props: {
  groups: Map<ReturnType<typeof outcome>, ReschedulePosition[]>;
  review: RescheduleReview;
  confirm: boolean;
}) {
  const t = useTranslations('Planner');
  return (['blocked', 'request', 'update', 'silent'] as const).map((action) => {
    const entries = props.groups.get(action);
    if (!entries) {
      return null;
    }
    return (
      <section key={action}>
        <h4
          className={
            action === 'request' || action === 'blocked'
              ? 'rounded-t-md bg-warning-soft px-4 py-2 text-heading-3 text-warning'
              : 'rounded-t-md bg-secondary px-4 py-2 text-heading-3'
          }
        >
          {t(`reschedule_group_${action}`, { count: entries.length })}
        </h4>
        {props.confirm && (action === 'request' || action === 'update') && (
          <p className="border-x border-border px-4 pt-2 text-heading-4">
            <q>{t(action === 'request' ? 'notice_reconfirm' : 'notice_rescheduled')}</q>
          </p>
        )}
        <PositionList review={props.review} entries={entries} action={action} />
      </section>
    );
  });
}

function focusStep(title: HTMLHeadingElement | null) {
  title?.focus();
}

function ReviewHeader(props: {
  review: RescheduleReview;
  title: string;
  pending: boolean;
  confirm: boolean;
  onBack: () => void;
}) {
  const format = useFormatter();
  const t = useTranslations('Planner');
  const { before, after } = props.review;
  const context = [
    before.date === after.date &&
      format.dateTime(new Date(before.date), {
        dateStyle: 'full',
        timeZone: 'UTC',
      }),
    before.venue === after.venue && before.venue,
    before.timezone === after.timezone && before.timezone,
  ].filter(Boolean);
  return (
    <DialogHeader>
      <Button
        className="-ms-2 max-w-full justify-self-start"
        variant="ghost"
        disabled={props.pending}
        onClick={props.onBack}
      >
        <ChevronLeftIcon aria-hidden="true" />
        {props.confirm ? t('review_schedule') : props.title}
      </Button>
      <DialogTitle
        key={String(props.confirm)}
        ref={focusStep}
        tabIndex={-1}
        className="text-heading-1"
      >
        {props.confirm ? t('review_notifications') : t('review_schedule')}
      </DialogTitle>
      <DialogDescription
        className={context.length ? 'text-heading-4 text-subtle-foreground' : 'sr-only'}
      >
        {context.join(' · ') || props.title}
      </DialogDescription>
    </DialogHeader>
  );
}

export function ReschedulePreview(props: {
  review: RescheduleReview;
  title: string;
  published: boolean;
  pending: boolean;
  onBack: () => void;
  onApply: (reconfirm: boolean) => void;
}) {
  const t = useTranslations('Planner');
  const [reconfirm, setReconfirm] = useState(true);
  const [confirm, setConfirm] = useState(false);
  const { positions } = props.review;
  const groups = Map.groupBy(positions, (entry) => outcome(entry, reconfirm));
  const requests = groups.get('request')?.length ?? 0;
  const updates = groups.get('update')?.length ?? 0;
  const count = requests + updates;
  const blocked = groups.has('blocked');
  function back() {
    if (confirm) {
      setConfirm(false);
    } else {
      props.onBack();
    }
  }

  return (
    <div data-unsaved="true" className="@container grid min-w-0 gap-4">
      <ReviewHeader
        review={props.review}
        title={props.title}
        pending={props.pending}
        confirm={confirm}
        onBack={back}
      />
      <RescheduleTimes review={props.review} />
      {confirm ? (
        <div className="grid gap-1">
          <h3 className="text-heading-2">{t('notice_total', { count })}</h3>
          <p>{t('reschedule_delivery')}</p>
        </div>
      ) : (
        <h3 className="text-heading-2">{t('reply_again')}</h3>
      )}
      <div className="grid gap-3">
        <PositionGroups groups={groups} review={props.review} confirm={confirm} />
        <ExistingReplies review={props.review} />
        {!confirm && positions.some((entry) => !entry.blocked && entry.status === 'accepted') && (
          <Label className="text-body-sm">
            <Checkbox
              checked={reconfirm}
              disabled={props.pending}
              onCheckedChange={(checked) => {
                setReconfirm(checked === true);
              }}
            />
            {t('request_reconfirmation')}
          </Label>
        )}
      </div>
      <p className="border-t border-border pt-3">
        {t(props.published ? 'published_order_unchanged' : 'order_stays_draft')}
      </p>
      <DialogFooter>
        <Button variant="outline" disabled={props.pending} onClick={back}>
          {t('review_back')}
        </Button>
        {!confirm && count > 0 ? (
          <Button
            key="review"
            disabled={blocked}
            onClick={() => {
              setConfirm(true);
            }}
          >
            {t(updates ? 'review_notice_count' : 'review_request_count', {
              count,
            })}
            <ArrowRightIcon aria-hidden="true" />
          </Button>
        ) : (
          <Button
            key="apply"
            disabled={blocked}
            loading={props.pending}
            onClick={() => {
              props.onApply(reconfirm);
            }}
          >
            {count
              ? t(updates ? 'apply_notices' : 'apply_requests', { count })
              : t('apply_reschedule')}
          </Button>
        )}
      </DialogFooter>
    </div>
  );
}

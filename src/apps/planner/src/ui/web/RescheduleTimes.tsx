import { ArrowRightIcon } from 'lucide-react';
import { useFormatter, useTranslations } from 'use-intl';
import type { PlanTime, ReschedulePosition, RescheduleReview } from '../../contracts';
import { dateAtOffset, slotClock } from '../../Schedule';
import { slotMinutes } from '../../Volunteers';

type Schedule = RescheduleReview['before'];

function sameTime(review: RescheduleReview, slot: PlanTime) {
  const { before, after } = review;
  const next = after.times.find((time) => time.id === slot.id);
  return (
    next &&
    before.timezone === after.timezone &&
    dateAtOffset(before.date, slot.dayOffset) === dateAtOffset(after.date, next.dayOffset) &&
    slot.time === next.time &&
    slot.kind === next.kind &&
    slotMinutes(slot) === slotMinutes(next) &&
    slot.optIn === next.optIn
  );
}

function Start(props: { slot?: PlanTime; date: string; single: boolean; attendance: boolean }) {
  const t = useTranslations('Planner');
  const { slot } = props;
  if (!slot) {
    return <span>—</span>;
  }
  const attendance = slot.optIn ? 'call_selected' : 'call_everyone';
  return (
    <div className="grid gap-0.5">
      {(!props.single || slot.label) && (
        <span className="text-label">{[t(slot.kind), slot.label].filter(Boolean).join(' · ')}</span>
      )}
      {slot.dayOffset !== 0 && <span>{dateAtOffset(props.date, slot.dayOffset)}</span>}
      <strong className={props.single ? 'text-heading-1' : 'text-heading-2'}>{slot.time}</strong>
      <span className="text-body-sm">{t('minutes', { count: slotMinutes(slot) })}</span>
      {props.attendance && slot.kind !== 'service' && (
        <span>{t(slot.optIn === undefined ? 'call_inherit' : attendance)}</span>
      )}
    </div>
  );
}

function Comparison(props: { before: React.ReactNode; after: React.ReactNode }) {
  return (
    <>
      <div>{props.before}</div>
      <ArrowRightIcon className="size-5 self-center text-subtle-foreground" aria-hidden="true" />
      <div className="text-primary">{props.after}</div>
    </>
  );
}

export function RescheduleTimes(props: { review: RescheduleReview }) {
  const t = useTranslations('Planner');
  const format = useFormatter();
  const { before, after } = props.review;
  const kept = before.times.filter((slot) => sameTime(props.review, slot));
  const starts = kept.filter((slot) => slot.kind === 'service');
  const ids = new Set([...before.times, ...after.times].map((slot) => slot.id));
  for (const slot of kept) {
    ids.delete(slot.id);
  }
  const fields = (['date', 'venue', 'timezone'] as const).filter(
    (field) => before[field] !== after[field],
  );
  const single =
    !fields.length &&
    ids.size === 1 &&
    before.times.some((slot) => ids.has(slot.id) && slot.kind === 'service') &&
    after.times.some((slot) => ids.has(slot.id) && slot.kind === 'service');
  function detail(schedule: Schedule, field: (typeof fields)[number]) {
    const value = schedule[field];
    return (
      <>
        <div className="text-label">{t(field)}</div>
        <strong className="text-heading-3">
          {field === 'date'
            ? format.dateTime(new Date(value), {
                dateStyle: 'full',
                timeZone: 'UTC',
              })
            : value || t('no_venue')}
        </strong>
      </>
    );
  }
  return (
    <div className="grid items-center gap-3 rounded-md bg-accent px-4 py-3 @2xl:flex @2xl:gap-6 @2xl:px-6">
      <div className="grid flex-1 grid-cols-[1fr_auto_1fr] gap-x-3 gap-y-1 text-center tabular-nums">
        <span className="text-heading-4">{t(single ? 'current_start' : 'current_schedule')}</span>
        <span className="col-start-3 text-heading-4">
          {t(single ? 'new_start' : 'proposed_schedule')}
        </span>
        {fields.map((field) => (
          <Comparison key={field} before={detail(before, field)} after={detail(after, field)} />
        ))}
        {[...ids].map((id) => {
          const left = before.times.find((slot) => slot.id === id);
          const right = after.times.find((slot) => slot.id === id);
          const options = { single, attendance: left?.optIn !== right?.optIn };
          return (
            <Comparison
              key={id}
              before={<Start slot={left} date={before.date} {...options} />}
              after={<Start slot={right} date={after.date} {...options} />}
            />
          );
        })}
      </div>
      {starts.length > 0 && (
        <div className="border-t border-primary/20 pt-2 text-center text-heading-4 @2xl:w-2/5 @2xl:border-s @2xl:border-t-0 @2xl:py-2 @2xl:ps-6">
          {starts.map((slot) => (
            <p key={slot.id}>
              {t('same_start', {
                time:
                  before.date === after.date
                    ? slotClock(slot, before.date)
                    : `${dateAtOffset(before.date, slot.dayOffset)} · ${slot.time}`,
              })}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

function Duties(props: { schedule: Schedule; ids: string[]; showDate: boolean }) {
  const t = useTranslations('Planner');
  const { schedule } = props;
  return (
    <div className="grid gap-1">
      {schedule.times
        .filter((slot) => props.ids.includes(slot.id))
        .map((slot) => (
          <span key={slot.id}>
            {[
              slot.kind !== 'service' && t(slot.kind),
              slot.label,
              (props.showDate || slot.dayOffset !== 0) &&
                dateAtOffset(schedule.date, slot.dayOffset),
              slot.time,
              t('minutes', { count: slotMinutes(slot) }),
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
        ))}
    </div>
  );
}

export function DutyComparison(props: {
  review: RescheduleReview;
  entry: ReschedulePosition;
  unchanged: boolean;
}) {
  const t = useTranslations('Planner');
  const { before, after } = props.review;
  const showDate = before.date !== after.date;
  if (props.unchanged) {
    return <Duties schedule={after} ids={props.entry.after} showDate={showDate} />;
  }
  if (showDate || props.entry.before.length > 1 || props.entry.after.length > 1) {
    return (
      <div className="grid gap-2 tabular-nums">
        <div>
          <strong>{t('current_schedule')}</strong>
          <Duties schedule={before} ids={props.entry.before} showDate={showDate} />
        </div>
        <div>
          <strong>{t('proposed_schedule')}</strong>
          <Duties schedule={after} ids={props.entry.after} showDate={showDate} />
        </div>
      </div>
    );
  }
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 tabular-nums">
      <div className="text-end">
        <span className="sr-only">{t('current_schedule')}</span>
        <Duties schedule={before} ids={props.entry.before} showDate={showDate} />
      </div>
      <ArrowRightIcon className="size-4" aria-hidden="true" />
      <div>
        <span className="sr-only">{t('proposed_schedule')}</span>
        <Duties schedule={after} ids={props.entry.after} showDate={showDate} />
      </div>
    </div>
  );
}

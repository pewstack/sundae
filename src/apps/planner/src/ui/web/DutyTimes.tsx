import { useFormatter, useTranslations } from 'use-intl';
import type { Duty, Opportunity } from '../../contracts';
import { dateAtOffset, localDate } from '../../Schedule';
import { positionGroup, slotMinutes } from '../../Volunteers';

type Assignment = Duty | Opportunity;
type Slot = Duty['times'][number];

export function dutyDate(duty: Assignment) {
  const first = duty.times.find((slot) => slot.kind === 'service') ?? duty.times[0];
  return dateAtOffset(duty.date, first?.dayOffset ?? 0);
}

export function dutyName(duty: Assignment) {
  return [duty.name, duty.seat].filter(Boolean).join(' · ');
}

export function DutyContext(props: { duty: Assignment; churchName: string }) {
  const t = useTranslations('Planner');
  const { duty } = props;
  return (
    <div className="text-body-sm text-subtle-foreground">
      <p>{[positionGroup(duty.group), duty.venue || t('no_venue')].filter(Boolean).join(' · ')}</p>
      <p>
        {props.churchName} · {duty.timezone.replaceAll('_', ' ')}
      </p>
    </div>
  );
}

export function DutyDate(props: { date: string }) {
  const format = useFormatter();
  return (
    <time dateTime={props.date} className="font-semibold text-primary">
      {format.dateTime(new Date(props.date), {
        timeZone: 'UTC',
        dateStyle: 'full',
      })}
    </time>
  );
}

function finish(slot: Slot) {
  return slot.start + slotMinutes(slot) * 60_000;
}

function useClock(duty: Assignment) {
  const format = useFormatter();
  const day = dutyDate(duty);
  return (instant: number) => {
    const timeZone = duty.timezone;
    const time = format.dateTime(instant, {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    if (localDate(timeZone, new Date(instant)) === day) {
      return time;
    }
    return `${format.dateTime(instant, { timeZone, dateStyle: 'medium' })} · ${time}`;
  };
}

export function DutyTimeline(props: { duty: Assignment }) {
  const t = useTranslations('Planner');
  const { duty } = props;
  const clock = useClock(duty);
  const end = Math.max(...duty.times.map(finish));
  const serviceDay = dutyDate(duty);
  if (!duty.times.length) {
    return null;
  }
  return (
    <ol className="grid gap-3 text-body-md leading-tight">
      {duty.times.map((slot) => {
        const date = dateAtOffset(duty.date, slot.dayOffset);
        return (
          <li
            key={slot.id}
            className="relative grid grid-cols-[0.5rem_3.5rem_1fr] items-baseline gap-x-3 before:absolute before:start-[3px] before:top-2.5 before:h-[calc(100%+0.75rem)] before:w-0.5 before:bg-border"
          >
            <span className="z-10 size-2 rounded-full bg-success ring-2 ring-background" />
            <time
              className="font-semibold"
              data-numeric
              dateTime={new Date(slot.start).toISOString()}
            >
              {slot.time}
            </time>
            <span>
              {t(slot.kind === 'service' ? 'duty_service' : slot.kind)}
              {finish(slot) !== end && (
                <span className="text-body-sm text-subtle-foreground">
                  {' · '}
                  {slot.kind === 'service'
                    ? t('finish_at', { time: clock(finish(slot)) })
                    : t('minutes', { count: slotMinutes(slot) })}
                </span>
              )}
            </span>
            {date !== serviceDay && (
              <span className="col-span-2 col-start-2 text-body-sm">
                <DutyDate date={date} />
              </span>
            )}
          </li>
        );
      })}
      <li className="z-10 flex items-baseline gap-3">
        <span className="size-2 shrink-0 rounded-full bg-success ring-2 ring-background" />
        <time
          data-numeric
          className="min-w-14 font-semibold"
          dateTime={new Date(end).toISOString()}
        >
          {clock(end)}
        </time>
        {t('duty_finish')}
      </li>
    </ol>
  );
}

export function Arrival(props: { duty: Duty }) {
  const t = useTranslations('Planner');
  const { duty } = props;
  const clock = useClock(duty);
  const service = duty.times.find((slot) => slot.kind === 'service');
  const call = duty.times.find(
    (slot) =>
      (slot.kind === 'arrival' || slot.kind === 'setup') &&
      slot.dayOffset === service?.dayOffset &&
      slot.start <= service.start,
  );
  const first = call ?? service ?? duty.times[0];
  if (!first) {
    return null;
  }
  const simple =
    service &&
    duty.times.every(
      (slot) => slot === service || (slot === call && finish(slot) <= finish(service)),
    );
  return (
    <div className="grid gap-2">
      <p className="text-3xl font-bold tracking-tight text-primary @md:text-4xl">
        {call
          ? t('arrive_at', { time: call.time })
          : `${t(first.kind === 'service' ? 'duty_service' : first.kind)} · ${first.time}`}
      </p>
      {simple ? (
        <p className="text-body-md text-subtle-foreground">
          {call && <>{t('duty_start', { time: service.time })} · </>}
          {t('finish_at', { time: clock(finish(service)) })}
        </p>
      ) : (
        <DutyTimeline duty={duty} />
      )}
    </div>
  );
}

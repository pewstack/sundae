import { Badge } from '@sundae/design-system/components/badge';
import { Button } from '@sundae/design-system/components/button';
import { Timeline, TimelineItem } from '@sundae/design-system/components/timeline';
import { cn } from '@sundae/design-system/lib/utils';
import { useAppNavigation } from '@sundae/libs/navigation';
import { BanIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import { useFormatter, useLocale, useNow, useTranslations } from 'use-intl';
import type { AgendaEntry, PlanCalendar, PlannerView } from '../../contracts';
import { dateAtOffset, localDate } from '../../Schedule';
import { MonthNavigation, moveMonth } from './Pagination';
import { servicePath } from './ServicePath';

type CalendarProps = {
  calendar: PlanCalendar;
  timezone: string;
  view: PlannerView;
  selectDay: (day: string) => void;
};

function keyboardDay(event: React.KeyboardEvent, day: string, column: number) {
  switch (event.key) {
    case 'ArrowLeft': {
      return dateAtOffset(day, -1);
    }
    case 'ArrowRight': {
      return dateAtOffset(day, 1);
    }
    case 'ArrowUp': {
      return dateAtOffset(day, -7);
    }
    case 'ArrowDown': {
      return dateAtOffset(day, 7);
    }
    case 'Home': {
      return dateAtOffset(day, -column);
    }
    case 'End': {
      return dateAtOffset(day, 6 - column);
    }
    case 'PageUp': {
      return moveMonth(day, event.shiftKey ? -12 : -1);
    }
    case 'PageDown': {
      return moveMonth(day, event.shiftKey ? 12 : 1);
    }
    default: {
      return null;
    }
  }
}

function Month(props: CalendarProps & { focusDay: React.RefObject<string | null> }) {
  const t = useTranslations('Planner');
  const locale = useLocale();
  const format = useFormatter();
  const { month, day, markers } = props.calendar;
  const first = `${month}-01`;
  const today = localDate(props.timezone, useNow());
  const [cursor, setCursor] = useState(
    [day, today].find((date) => date.startsWith(month)) ?? first,
  );
  const last = new Date(first);
  last.setUTCMonth(last.getUTCMonth() + 1, 0);
  // English (US) starts on Sunday. The French, Swedish and Russian catalogues start on Monday.
  const weekStart = locale === 'en' ? 0 : 1;
  const start = (new Date(first).getUTCDay() - weekStart + 7) % 7;
  const weeks = Math.ceil((start + last.getUTCDate()) / 7);
  const weekdays = Array.from(
    { length: 7 },
    (_, index) => new Date(Date.UTC(2023, 0, 1 + weekStart + index)),
  );

  function dayCell(index: number) {
    const number = index - start + 1;
    if (number < 1 || number > last.getUTCDate()) {
      return <td key={index} aria-hidden="true" />;
    }
    const date = dateAtOffset(first, number - 1);
    const selected = date === day;
    const marked = markers.includes(date);
    const full = format.dateTime(new Date(date), { dateStyle: 'full', timeZone: 'UTC' });
    return (
      <td key={date} className="p-0 text-center">
        <Button
          id={`planner-day-${date}`}
          ref={(element) => {
            if (element && props.focusDay.current === date) {
              props.focusDay.current = null;
              element.focus();
            }
          }}
          tabIndex={date === cursor ? 0 : -1}
          variant={selected ? 'default' : 'ghost'}
          size="icon"
          className={cn(
            'relative rounded-full font-normal',
            !selected && 'text-foreground',
            date === today && 'ring-2 ring-primary ring-inset',
            date === today && selected && 'ring-primary-foreground ring-offset-1',
          )}
          aria-current={date === today ? 'date' : undefined}
          aria-pressed={selected}
          aria-label={marked ? t('marked_date', { date: full }) : full}
          onClick={() => {
            props.selectDay(date);
          }}
          onFocus={() => {
            setCursor(date);
          }}
          onKeyDown={(event) => {
            const target = keyboardDay(event, date, index % 7);
            if (!target || target < '0001-01-01' || target > '9999-12-31') {
              return;
            }
            event.preventDefault();
            const id = `planner-day-${target}`;
            if (target.startsWith(month)) {
              document.querySelector<HTMLElement>(`#${id}`)?.focus();
            } else {
              props.focusDay.current = target;
              props.selectDay(target);
            }
          }}
        >
          {format.number(number)}
          {marked && (
            <span
              aria-hidden="true"
              className={cn(
                'absolute bottom-0.5 size-1 rounded-full',
                selected ? 'bg-primary-foreground' : 'bg-primary',
              )}
            />
          )}
        </Button>
      </td>
    );
  }

  return (
    <div>
      <MonthNavigation
        month={month}
        onChange={(target) => {
          props.selectDay(`${target}-01`);
        }}
      />
      <table
        className="w-full table-fixed text-body-sm"
        aria-labelledby="planner-month"
        data-numeric
      >
        <thead>
          <tr>
            {weekdays.map((date) => (
              <th
                key={date.getUTCDay()}
                scope="col"
                className="py-1 text-center text-caption-bold text-subtle-foreground"
                abbr={format.dateTime(date, { weekday: 'long', timeZone: 'UTC' })}
              >
                {format.dateTime(date, { weekday: 'short', timeZone: 'UTC' })}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: weeks }, (_, row) => (
            <tr key={dateAtOffset(first, row * 7)}>
              {weekdays.map((_date, column) => dayCell(row * 7 + column))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function AgendaItem(props: { entry: AgendaEntry; view: PlannerView; showZone: boolean }) {
  const t = useTranslations('Planner');
  const { Link, pathname } = useAppNavigation();
  const { entry } = props;
  const service = entry.kind === 'service';
  return (
    <TimelineItem highlighted={service} className="pe-0">
      <Link
        href={servicePath(pathname, { ...props.view, plan: entry.planId })}
        className="flex w-full items-start gap-3 rounded-md p-2 text-start hover:bg-accent"
      >
        <time
          className="shrink-0 font-semibold"
          dateTime={`${entry.date}T${entry.time}`}
          data-numeric
        >
          {entry.time}
        </time>
        <span className="grid min-w-0 gap-0.5">
          <span className="font-semibold">
            {[service ? entry.serviceName : t(entry.kind), entry.label].filter(Boolean).join(' · ')}
          </span>
          <span className="text-caption font-normal text-subtle-foreground">
            {[
              !service && entry.serviceName,
              entry.title,
              entry.venue,
              props.showZone && entry.timezone.replaceAll('_', ' '),
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
          {entry.cancelled && (
            <Badge variant="destructive">
              <BanIcon aria-hidden="true" />
              {t('cancelled')}
            </Badge>
          )}
        </span>
      </Link>
    </TimelineItem>
  );
}

export function PlanCalendarView(props: CalendarProps) {
  const t = useTranslations('Planner');
  const format = useFormatter();
  const focusDay = useRef<string | null>(null);
  const { day, month, agenda } = props.calendar;
  const zones = new Set(agenda.map((entry) => entry.timezone));
  return (
    <div className="grid min-w-0 gap-6 py-4 @2xl:grid-cols-[20rem_1fr]">
      <div className="pb-4">
        <Month key={month} {...props} focusDay={focusDay} />
      </div>
      <section className="grid content-start gap-2 pb-4" aria-live="polite">
        <h2 className="border-b border-primary/30 pb-2 text-heading-2 text-heading">
          {format.dateTime(new Date(day), {
            weekday: 'short',
            day: 'numeric',
            month: 'short',
            year: 'numeric',
            timeZone: 'UTC',
          })}
        </h2>
        {agenda.length ? (
          <Timeline className="ms-2 border-solid">
            {agenda.map((entry) => (
              <AgendaItem
                key={`${entry.planId}-${entry.id}`}
                entry={entry}
                view={props.view}
                showZone={zones.size > 1}
              />
            ))}
          </Timeline>
        ) : (
          <p className="text-body-sm text-subtle-foreground">{t('empty_agenda')}</p>
        )}
        {zones.size === 1 && (
          <p className="text-caption text-subtle-foreground">
            {agenda[0]?.timezone.replaceAll('_', ' ')}
          </p>
        )}
      </section>
    </div>
  );
}

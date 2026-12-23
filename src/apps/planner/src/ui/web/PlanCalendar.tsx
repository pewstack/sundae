import { Badge } from '@sundae/design-system/components/badge';
import { Button } from '@sundae/design-system/components/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from '@sundae/design-system/components/dialog';
import { Timeline, TimelineItem } from '@sundae/design-system/components/timeline';
import { cn } from '@sundae/design-system/lib/utils';
import {
  ArrowUpRightIcon,
  BanIcon,
  CalendarDaysIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  XIcon,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { useFormatter, useLocale, useNow, useTranslations } from 'use-intl';
import type { AgendaEntry, PlanCalendar } from '../../contracts';
import { dateAtOffset, localDate } from '../../Schedule';
import type { PlanNavigation } from './usePlanNavigation';

type CalendarProps = {
  calendar: PlanCalendar;
  timezone: string;
  navigation: PlanNavigation;
  scheduleLink?: string;
};

function moveMonth(day: string, offset: number) {
  const date = new Date(day);
  const target = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + offset);
  if (date.getUTCFullYear() < 1 || date.getUTCFullYear() > 9999) {
    return null;
  }
  const last = new Date(date);
  last.setUTCMonth(last.getUTCMonth() + 1, 0);
  date.setUTCDate(Math.min(target, last.getUTCDate()));
  return date.toISOString().slice(0, 10);
}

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

function Month(props: CalendarProps) {
  const t = useTranslations('Planner');
  const locale = useLocale();
  const format = useFormatter();
  const { month, day, markers } = props.calendar;
  const first = `${month}-01`;
  const today = localDate(props.timezone, useNow());
  const [cursor, setCursor] = useState(
    [day, today].find((date) => date.startsWith(month)) ?? first,
  );
  const previous = moveMonth(first, -1);
  const next = moveMonth(first, 1);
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
  const label = format.dateTime(new Date(first), {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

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
            props.navigation.selectDay(date);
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
              props.navigation.changeMonth(target.slice(0, 7), id);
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
      <div className="mb-2 flex items-center">
        <h2 className="me-auto text-heading-2 text-heading" aria-live="polite">
          {label}
        </h2>
        <Button
          variant="ghost"
          size="icon"
          id="planner-month-previous"
          aria-label={t('previous_month')}
          disabled={!previous}
          onClick={() => {
            if (previous) {
              props.navigation.changeMonth(previous.slice(0, 7), 'planner-month-previous');
            }
          }}
        >
          <ChevronLeftIcon aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          id="planner-month-next"
          aria-label={t('next_month')}
          disabled={!next}
          onClick={() => {
            if (next) {
              props.navigation.changeMonth(next.slice(0, 7), 'planner-month-next');
            }
          }}
        >
          <ChevronRightIcon aria-hidden="true" />
        </Button>
      </div>
      <table className="w-full table-fixed text-body-sm" aria-label={label} data-numeric>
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

function AgendaItem(props: { entry: AgendaEntry; navigation: PlanNavigation; showZone: boolean }) {
  const t = useTranslations('Planner');
  const { entry } = props;
  const service = entry.kind === 'service';
  return (
    <TimelineItem highlighted={service} className="pe-0">
      <Button
        variant="ghost"
        className="w-full items-start justify-start gap-2 px-1 text-start text-body-sm text-foreground"
        onClick={() => {
          props.navigation.open({
            plan: entry.planId,
            groupId: entry.serviceTypeId,
            page: entry.page,
            serviceId: service ? entry.id : undefined,
          });
        }}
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
      </Button>
    </TimelineItem>
  );
}

function CalendarBody(props: CalendarProps) {
  const t = useTranslations('Planner');
  const format = useFormatter();
  const { day, month, agenda } = props.calendar;
  const zones = new Set(agenda.map((entry) => entry.timezone));
  return (
    <div className="grid min-w-0 gap-4 divide-y divide-border">
      <div className="pb-4">
        <Month key={month} {...props} />
      </div>
      <section className="grid gap-2 pb-4" aria-live="polite">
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
                navigation={props.navigation}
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
      {props.scheduleLink && (
        <Button variant="link" className="justify-self-start px-0" asChild>
          <a href={props.scheduleLink}>
            <CalendarDaysIcon aria-hidden="true" />
            {t('my_schedule')}
            <ArrowUpRightIcon aria-hidden="true" />
          </a>
        </Button>
      )}
    </div>
  );
}

export function CalendarRail(props: CalendarProps) {
  const t = useTranslations('Planner');
  return (
    <aside
      aria-label={t('plans_calendar')}
      className="hidden border-e border-border pe-4 @4xl/plans:block"
    >
      {!props.navigation.calendarOpen && <CalendarBody {...props} />}
    </aside>
  );
}

export function CalendarDialog(props: CalendarProps) {
  const t = useTranslations('Planner');
  const format = useFormatter();
  const { navigation, calendar } = props;
  const showResults = useRef(false);
  return (
    <Dialog
      open={navigation.calendarOpen}
      onOpenChange={(open) => {
        navigation.setCalendarOpen(open);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" className="@4xl/plans:hidden">
          <CalendarDaysIcon aria-hidden="true" />
          {format.dateTime(new Date(calendar.day), { dateStyle: 'medium', timeZone: 'UTC' })}
        </Button>
      </DialogTrigger>
      <DialogContent
        data-private=""
        aria-describedby={undefined}
        className="px-1 sm:max-w-sm sm:px-4"
        onCloseAutoFocus={(event) => {
          if (showResults.current) {
            event.preventDefault();
            showResults.current = false;
            navigation.selectDay(calendar.day);
          }
        }}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          document
            .querySelector<HTMLElement>('[data-slot="dialog-content"] [tabindex="0"]')
            ?.focus();
        }}
      >
        <div className="flex items-center justify-between px-2">
          <DialogTitle>{t('plans_calendar')}</DialogTitle>
          <DialogClose asChild>
            <Button size="icon" variant="ghost" aria-label={t('close')}>
              <XIcon aria-hidden="true" />
            </Button>
          </DialogClose>
        </div>
        <CalendarBody {...props} />
        {calendar.agenda.length > 0 && (
          <Button
            onClick={() => {
              showResults.current = true;
              navigation.setCalendarOpen(false);
            }}
          >
            {t('show_plans')}
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}

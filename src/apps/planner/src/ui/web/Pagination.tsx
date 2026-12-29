import { Button } from '@sundae/design-system/components/button';
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import { useFormatter, useTranslations } from 'use-intl';

export function moveMonth(day: string, offset: number) {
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

export function MonthNavigation(props: {
  month: string;
  onChange: (month: string, focus: string) => void;
}) {
  const format = useFormatter();
  const t = useTranslations('Planner');
  const first = `${props.month}-01`;
  const previous = moveMonth(first, -1);
  const next = moveMonth(first, 1);
  const label = format.dateTime(new Date(first), {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

  return (
    <div className="mb-2 flex items-center">
      <h2 id="planner-month" className="me-auto text-heading-2 text-heading" aria-live="polite">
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
            props.onChange(previous.slice(0, 7), 'planner-month-previous');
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
            props.onChange(next.slice(0, 7), 'planner-month-next');
          }
        }}
      >
        <ChevronRightIcon aria-hidden="true" />
      </Button>
    </div>
  );
}

export function Pages(props: { page: number; hasNext: boolean; onPage: (page: number) => void }) {
  const t = useTranslations('Planner');
  if (!props.page && !props.hasNext) {
    return null;
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <Button
        variant="link"
        disabled={!props.page}
        onClick={() => {
          props.onPage(props.page - 1);
        }}
      >
        {t('previous')}
      </Button>
      <output>{t('page', { page: props.page + 1 })}</output>
      <Button
        variant="link"
        disabled={!props.hasNext}
        onClick={() => {
          props.onPage(props.page + 1);
        }}
      >
        {t('next')}
      </Button>
    </div>
  );
}

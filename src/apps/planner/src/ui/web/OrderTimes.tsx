import { Badge } from '@sundae/design-system/components/badge';
import { Button } from '@sundae/design-system/components/button';
import { Field } from '@sundae/design-system/components/field';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { TableCell, TableHead, TableRow } from '@sundae/design-system/components/table';
import { cn } from '@sundae/design-system/lib/utils';
import { CheckIcon, TriangleAlertIcon } from 'lucide-react';
import { useFormatter, useTranslations } from 'use-intl';
import type { Plan, PlanTime } from '../../contracts';
import { durationLabel, orderedItems, timeOrder } from '../../Order';
import { chronological, slotClock } from '../../Schedule';

export type ServiceSelection = {
  selected?: string;
  onSelect: (id: string) => void;
};

// Keep the selected time when space is tight. Large schedules print as labeled
// lines in a single cell, so the order still fits on a portrait page.
const layouts = new Map([
  [
    2,
    {
      picker: '@xl/order:hidden',
      action: 'hidden @xl/order:inline-flex',
      column: 'hidden @xl/order:table-cell print:table-cell',
    },
  ],
  [
    3,
    {
      picker: '@2xl/order:hidden',
      action: 'hidden @2xl/order:inline-flex',
      column: 'hidden @2xl/order:table-cell print:table-cell',
    },
  ],
  [
    4,
    {
      picker: '@3xl/order:hidden',
      action: 'hidden @3xl/order:inline-flex',
      column: 'hidden @3xl/order:table-cell print:table-cell',
    },
  ],
]);

export function useOrderTimes(plan: Plan, service: ServiceSelection) {
  const format = useFormatter();
  const items = orderedItems(plan.order.items);
  const runs = chronological(plan.times)
    .filter((slot) => slot.kind === 'service')
    .map((slot) => ({ slot, ...timeOrder(plan.order, slot.id) }));
  const current = runs.find((run) => run.slot.id === service.selected) ?? runs[0];
  const date = format.dateTime(new Date(plan.date), { timeZone: 'UTC', dateStyle: 'medium' });

  function clock(slot: PlanTime, seconds: number) {
    const start = plan.starts[slot.id];
    if (start === undefined) {
      return '';
    }
    const instant = new Date(start + seconds * 1000);
    const timeZone = plan.timezone;
    const sameDay = format.dateTime(instant, { timeZone, dateStyle: 'medium' }) === date;
    return format.dateTime(instant, {
      timeZone,
      hourCycle: 'h23',
      hour: '2-digit',
      minute: '2-digit',
      second: seconds % 60 ? '2-digit' : undefined,
      day: sameDay ? undefined : 'numeric',
      month: sameDay ? undefined : 'short',
    });
  }

  const layout = layouts.get(runs.length);
  const columns = !layout && current ? [current] : runs;
  const selectedColumn =
    runs.length > 1 ? 'not-print:bg-primary/5 not-print:font-semibold' : undefined;
  return {
    items,
    label: (slot: PlanTime) => slotClock(slot, plan.date),
    runs,
    current,
    clock,
    onSelect: service.onSelect,
    target: plan.order.targetMinutes,
    columns,
    colSpan: columns.length + 4,
    pickerClass: layout?.picker,
    actionClass: layout?.action,
    columnClass: (slot: PlanTime) => (slot === current?.slot ? selectedColumn : layout?.column),
  };
}

export type OrderTimes = ReturnType<typeof useOrderTimes>;

export function ServicePicker(props: { times: OrderTimes; className?: string }) {
  const t = useTranslations('Planner');
  const { current, runs, onSelect } = props.times;
  if (!current || runs.length < 2) {
    return null;
  }
  return (
    <Field label={t('service')} className={cn('max-w-full print:hidden', props.className)}>
      <NativeSelect
        value={current.slot.id}
        onChange={(event) => {
          onSelect(event.target.value);
        }}
      >
        {runs.map(({ slot }) => (
          <NativeSelectOption key={slot.id} value={slot.id}>
            {[props.times.label(slot), slot.label].filter(Boolean).join(' · ')}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </Field>
  );
}

export function TimeHeadings(props: { times: OrderTimes }) {
  const t = useTranslations('Planner');
  const { current, clock, runs, onSelect } = props.times;
  return props.times.columns.map(({ slot, total }) => {
    const selected = slot === current?.slot;
    const start = props.times.label(slot);
    const heading = slot.dayOffset ? clock(slot, 0) || start : start;
    const range = `${start} – ${clock(slot, total)}`;
    const label = [range, slot.label].filter(Boolean).join(' · ');
    return (
      <TableHead
        key={slot.id}
        className={cn(
          'w-18 px-1 text-center @xl/order:w-20 print:w-18',
          props.times.columnClass(slot),
          runs.length > 4 && 'print:w-32',
        )}
      >
        {props.times.actionClass && (
          <Button
            variant="outline"
            className={cn(
              'w-full gap-1 border-input px-0 aria-pressed:border-primary aria-pressed:bg-accent aria-pressed:font-bold aria-pressed:text-primary print:hidden!',
              props.times.actionClass,
            )}
            aria-label={label}
            title={label}
            aria-pressed={selected}
            onClick={() => {
              onSelect(slot.id);
            }}
          >
            {selected && <CheckIcon aria-hidden="true" />}
            <time>{heading}</time>
          </Button>
        )}
        <time
          aria-label={start}
          className={cn(
            'print:inline!',
            props.times.pickerClass,
            runs.length > 4 && 'print:hidden!',
          )}
        >
          {heading}
        </time>
        {runs.length > 4 && <span className="hidden print:inline">{t('service')}</span>}
      </TableHead>
    );
  });
}

function Start(props: { times: OrderTimes; run: OrderTimes['runs'][number]; id?: string }) {
  const t = useTranslations('Planner');
  const { slot, total, offsets } = props.run;
  const seconds = props.id === undefined ? total : offsets.get(props.id);
  if (seconds === undefined) {
    return (
      <>
        <span aria-hidden="true">—</span>
        <span className="sr-only">{t('not_included', { time: props.times.label(slot) })}</span>
      </>
    );
  }
  return <time>{props.times.clock(slot, seconds)}</time>;
}

export function StartCells(props: { times: OrderTimes; id?: string }) {
  const { current, runs } = props.times;
  if (runs.length > 4 && current) {
    return (
      <TableCell
        className={cn(
          'px-1 text-center @max-lg/order:w-18 print:text-start',
          props.times.columnClass(current.slot),
        )}
      >
        <span className="print:hidden">
          <Start {...props} run={current} />
        </span>
        {runs.map((run) => (
          <span key={run.slot.id} className="hidden print:block" data-numeric>
            {props.times.label(run.slot)} → <Start {...props} run={run} />
          </span>
        ))}
      </TableCell>
    );
  }
  return runs.map((run) => (
    <TableCell
      key={run.slot.id}
      className={cn('px-1 text-center @max-lg/order:w-18', props.times.columnClass(run.slot))}
    >
      <Start {...props} run={run} />
    </TableCell>
  ));
}

export function ServiceEnd(props: { times: OrderTimes; lengthClass: string }) {
  const t = useTranslations('Planner');
  const { runs, target, clock } = props.times;
  return (
    <>
      <TableRow className="bg-accent text-heading-4 text-primary print:break-after-avoid">
        <StartCells times={props.times} />
        <TableCell className={props.lengthClass} />
        <TableHead scope="row" colSpan={3} className="flex-1 px-1 py-2 text-heading-4 text-primary">
          {t('service_end')}
        </TableHead>
      </TableRow>
      <TableRow>
        <TableCell colSpan={props.times.colSpan} className="px-1">
          <div
            className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-caption text-subtle-foreground"
            data-numeric
          >
            {target !== null && <span>{t('target', { minutes: target })}</span>}
            {runs.map(({ slot, total, overrun }) => (
              <span
                key={slot.id}
                className={cn(
                  'flex flex-wrap items-baseline gap-x-2 gap-y-1 print:flex',
                  runs.length > 4 && slot !== props.times.current?.slot && 'hidden',
                )}
              >
                <strong>
                  {props.times.label(slot)} – {clock(slot, total)}
                </strong>
                {slot.label}
                <span>{t('total', { length: durationLabel(total) })}</span>
                {overrun > 0 && (
                  <Badge variant="warning">
                    <TriangleAlertIcon aria-hidden="true" />
                    {t('overrun', { length: durationLabel(overrun) })}
                  </Badge>
                )}
                {target !== null && total < target * 60 && (
                  <span>{t('under_target', { length: durationLabel(target * 60 - total) })}</span>
                )}
              </span>
            ))}
          </div>
        </TableCell>
      </TableRow>
    </>
  );
}

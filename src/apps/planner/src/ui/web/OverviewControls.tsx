import { Button } from '@sundae/design-system/components/button';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@sundae/design-system/components/dropdown-menu';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { Popover, PopoverContent, PopoverTrigger } from '@sundae/design-system/components/popover';
import {
  CalendarRangeIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  Rows3Icon,
  SlidersHorizontalIcon,
} from 'lucide-react';
import { useState } from 'react';
import { useFormatter, useTranslations } from 'use-intl';
import type { Overview, OverviewView, Period } from '../../contracts';
import { movePeriod } from '../../MultiWeek';
import { dateAtOffset } from '../../Schedule';

export type OverviewFilters = {
  overview: Overview;
  view?: OverviewView;
  onPeriod: (
    period: Period,
    compare: boolean,
    filters?: Pick<OverviewView, 'series' | 'season'>,
  ) => void;
};

const optionalRows = [
  'series',
  'season',
  'theme',
  'worshipLeader',
  'readiness',
  'positions',
] as const;
export type RowOption = (typeof optionalRows)[number];
export const rowKeys = [...optionalRows, 'plan_column', 'music_tab', 'teams_tab'] as const;
export type RowSettings = Record<(typeof rowKeys)[number], boolean>;

function FilterForm(props: OverviewFilters) {
  const t = useTranslations('Planner');
  const { period, compare, plans } = props.overview;
  const [range, setRange] = useState(period);
  const [filters, setFilters] = useState({
    series: props.view?.series,
    season: props.view?.season,
  });
  const last = dateAtOffset(range.from, 365);
  return (
    <form
      className="grid min-w-0 gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        props.onPeriod(range, compare && movePeriod(range, -1).from >= '0001-01-01', filters);
      }}
    >
      <Field label={t('from')}>
        <Input
          type="date"
          required
          min="0001-01-01"
          max="9999-12-31"
          value={range.from}
          onChange={(event) => {
            setRange({ ...range, from: event.target.value });
          }}
        />
      </Field>
      <Field label={t('through')}>
        <Input
          type="date"
          required
          min={range.from}
          max={last.startsWith('+') ? '9999-12-31' : last}
          value={range.to}
          onChange={(event) => {
            setRange({ ...range, to: event.target.value });
          }}
        />
      </Field>
      {(['series', 'season'] as const).map((field) => {
        const selected = filters[field];
        const names = new Set(plans.flatMap((plan) => (plan[field] ? [plan[field]] : [])));
        if (selected) {
          names.add(selected);
        }
        return (
          names.size > 0 && (
            <Field key={field} label={t(field)}>
              <NativeSelect
                value={selected ?? ''}
                onChange={(event) => {
                  setFilters({ ...filters, [field]: event.target.value || undefined });
                }}
              >
                <NativeSelectOption value="">{t('all')}</NativeSelectOption>
                {[...names].map((name) => (
                  <NativeSelectOption key={name} value={name}>
                    {name}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
          )
        );
      })}
      <Button type="submit">{t('apply_filters')}</Button>
    </form>
  );
}

function Filters(props: OverviewFilters) {
  const t = useTranslations('Planner');
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline">
          <SlidersHorizontalIcon aria-hidden="true" />
          {t('filters')}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" aria-label={t('filters')} data-private="">
        <FilterForm
          {...props}
          onPeriod={(...args) => {
            setOpen(false);
            props.onPeriod(...args);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

function PeriodNavigation(props: OverviewFilters) {
  const t = useTranslations('Planner');
  const format = useFormatter();
  const { period, compare } = props.overview;
  const previous = movePeriod(period, -1);
  const next = movePeriod(period, 1);
  const canCompare = previous.from >= '0001-01-01';
  const range = format.dateTimeRange(new Date(period.from), new Date(period.to), {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  return (
    <>
      <div className="flex min-w-0 items-center gap-2">
        <Button
          size="icon"
          variant="outline"
          aria-label={t('previous_period')}
          disabled={!canCompare || (compare && movePeriod(previous, -1).from < '0001-01-01')}
          onClick={() => {
            props.onPeriod(previous, compare);
          }}
        >
          <ChevronLeftIcon aria-hidden="true" />
        </Button>
        <span className="text-center text-heading-3 text-heading" data-numeric>
          {/* Server and browser ICU versions can use different spaces around the dash. */}
          {range.replaceAll('\u2009', ' ')}
        </span>
        <Button
          size="icon"
          variant="outline"
          aria-label={t('next_period')}
          disabled={next.to < period.to}
          onClick={() => {
            props.onPeriod(next, compare);
          }}
        >
          <ChevronRightIcon aria-hidden="true" />
        </Button>
      </div>
      <Field
        label={t('service_type')}
        className="w-full @md:w-auto @md:grid-cols-[auto_12rem] @md:items-center @md:gap-2"
      >
        <NativeSelect
          value={period.serviceTypeId ?? ''}
          onChange={(event) => {
            props.onPeriod({ ...period, serviceTypeId: event.target.value || undefined }, compare);
          }}
        >
          <NativeSelectOption value="">{t('all_types')}</NativeSelectOption>
          {props.overview.types.map((type) => (
            <NativeSelectOption key={type.id} value={type.id}>
              {type.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
      <Button
        aria-pressed={compare}
        aria-label={t('compare')}
        title={t('compare')}
        disabled={!canCompare && !compare}
        variant={compare ? 'secondary' : 'ghost'}
        className="ms-auto px-2"
        onClick={() => {
          props.onPeriod(period, !compare);
        }}
      >
        <CalendarRangeIcon aria-hidden="true" />
        <span className="hidden @5xl:inline">{t('compare')}</span>
      </Button>
    </>
  );
}

export function OverviewControls(
  props: OverviewFilters & {
    rows: RowSettings;
    coordinator: boolean;
    onToggle: (row: RowOption) => void;
  },
) {
  const t = useTranslations('Planner');
  const { overview, view } = props;
  return (
    <div className="grid min-w-0 gap-2 border-b border-border py-3">
      <div className="flex flex-wrap items-center gap-2">
        <PeriodNavigation {...props} />
        <Filters {...props} />
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <Button variant="outline">
              <Rows3Icon aria-hidden="true" />
              {t('rows')}
              <ChevronDownIcon aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent aria-label={t('rows')}>
            {optionalRows.map(
              (row) =>
                (row !== 'positions' || props.coordinator) && (
                  <DropdownMenuCheckboxItem
                    key={row}
                    checked={props.rows[row]}
                    onCheckedChange={() => {
                      props.onToggle(row);
                    }}
                    onSelect={(event) => {
                      event.preventDefault();
                    }}
                  >
                    {t(row)}
                  </DropdownMenuCheckboxItem>
                ),
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {(view?.series ?? view?.season) && (
        <div className="flex flex-wrap items-center gap-2 text-body-sm">
          {[view.series, view.season].filter(Boolean).join(' · ')}
          <Button
            variant="link"
            onClick={() => {
              props.onPeriod(overview.period, overview.compare, {});
            }}
          >
            {t('clear_filters')}
          </Button>
          {props.coordinator && (
            <span className="text-caption text-subtle-foreground">{t('batch_scope')}</span>
          )}
        </div>
      )}
    </div>
  );
}

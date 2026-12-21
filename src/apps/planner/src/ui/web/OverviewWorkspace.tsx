import { Badge } from '@sundae/design-system/components/badge';
import { Button } from '@sundae/design-system/components/button';
import { Empty } from '@sundae/design-system/components/empty';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { WorkspacePageHeader } from '@sundae/design-system/components/workspace';
import {
  ArrowUpRightIcon,
  CalendarDaysIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  MusicIcon,
  UsersIcon,
} from 'lucide-react';
import { useState } from 'react';
import { useFormatter, useTranslations } from 'use-intl';
import type {
  Overview,
  OverviewActions,
  OverviewPlan,
  OverviewService,
  Period,
  PlannerView,
  Workload,
} from '../../contracts';
import { musicReadiness, movePeriod, periodLength } from '../../MultiWeek';
import { dateAtOffset, localDate } from '../../Schedule';
import { BatchDialog } from './BatchDialog';
import { CopySelection } from './CopySelection';

type Props = {
  overview: Overview;
  churchName: string;
  actions?: OverviewActions;
  onPeriod: (period: Period, compare: boolean) => void;
  planLink: (view: PlannerView) => string;
};

function PeriodControls(props: Pick<Props, 'overview' | 'onPeriod'>) {
  const t = useTranslations('Planner');
  const { period, types, compare } = props.overview;
  const [range, setRange] = useState(period);
  const previous = movePeriod(period, -1);
  const next = movePeriod(period, 1);
  return (
    <form
      className="flex flex-wrap items-end gap-2 border-b border-border py-3"
      onSubmit={(event) => {
        event.preventDefault();
        props.onPeriod(range, compare);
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
          max={dateAtOffset(range.from, 365)}
          value={range.to}
          onChange={(event) => {
            setRange({ ...range, to: event.target.value });
          }}
        />
      </Field>
      <Field label={t('service_type')} className="w-full @md:w-48">
        <NativeSelect
          value={range.serviceTypeId ?? ''}
          onChange={(event) => {
            setRange({ ...range, serviceTypeId: event.target.value || undefined });
          }}
        >
          <NativeSelectOption value="">{t('all_types')}</NativeSelectOption>
          {types.map((type) => (
            <NativeSelectOption key={type.id} value={type.id}>
              {type.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
      <Button type="submit" variant="outline">
        {t('apply_filters')}
      </Button>
      <div className="flex items-center gap-1">
        <Button
          size="icon"
          variant="ghost"
          aria-label={t('previous_period')}
          disabled={previous.from < '0001-01-01'}
          onClick={() => {
            props.onPeriod(previous, compare);
          }}
        >
          <ChevronLeftIcon aria-hidden="true" />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          aria-label={t('next_period')}
          disabled={next.to < period.to}
          onClick={() => {
            props.onPeriod(next, compare);
          }}
        >
          <ChevronRightIcon aria-hidden="true" />
        </Button>
      </div>
      <Button
        aria-pressed={compare}
        variant={compare ? 'secondary' : 'ghost'}
        onClick={() => {
          props.onPeriod(period, !compare);
        }}
      >
        {t('compare')}
      </Button>
    </form>
  );
}

function Readiness(props: { service: OverviewService }) {
  const t = useTranslations('Planner');
  const readiness = musicReadiness(props.service);
  const { coverage, songs, missing, keyed, pinned } = props.service;
  return (
    <div className="grid gap-1 text-body-sm">
      <div className="flex items-baseline gap-2">
        <MusicIcon aria-hidden="true" className="size-4 shrink-0 self-start text-primary" />
        <div>
          <Badge variant={readiness === 'ready' ? 'published' : 'warning'}>
            {t('music_tab')} · {t(readiness)}
          </Badge>
          <p>{songs ? t('key_count', { keyed, songs }) : t('no_music')}</p>
          {pinned !== undefined && songs > 0 && <p>{t('chart_count', { pinned, songs })}</p>}
          {missing > 0 && <Badge variant="warning">{t('song_gaps', { count: missing })}</Badge>}
        </div>
      </div>
      {coverage && (
        <p className="flex items-center gap-2">
          <UsersIcon aria-hidden="true" className="size-4 shrink-0 text-primary" />
          {coverage.required
            ? t('confirmed', { count: coverage.accepted, total: coverage.required })
            : t('no_positions')}
        </p>
      )}
    </div>
  );
}

function ServiceColumn(props: {
  plan: OverviewPlan;
  service: OverviewService;
  previous: boolean;
  link: string;
}) {
  const t = useTranslations('Planner');
  const format = useFormatter();
  const { plan, service } = props;
  const fields = {
    series: plan.series ?? '',
    season: plan.season ?? '',
    theme: plan.theme,
    speaker: plan.speaker ?? '',
    worshipLeader: plan.worshipLeader ?? '',
    opening: service.opening || <Badge variant="warning">{t('missing_opening')}</Badge>,
    reading: service.reading,
  };
  return (
    <article className="row-span-9 grid min-w-0 grid-rows-subgrid gap-2 rounded-md border border-border bg-card p-3">
      <header className="grid content-start gap-1 border-b border-border pb-2">
        {props.previous && <Badge variant="secondary">{t('previous_period')}</Badge>}
        {plan.cancelled && <Badge variant="destructive">{t('cancelled')}</Badge>}
        <a
          href={props.link}
          className="flex items-start justify-between gap-1 text-heading-4 text-primary hover:underline"
        >
          <span>
            <time dateTime={plan.date}>
              {format.dateTime(new Date(plan.date), {
                timeZone: 'UTC',
                weekday: 'short',
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              })}
            </time>
            {' · '}
            {service.time}
          </span>
          <ArrowUpRightIcon className="size-4 shrink-0" aria-hidden="true" />
        </a>
        <h2 className="text-heading-3 text-heading">{plan.title || plan.service}</h2>
        <p className="text-caption text-subtle-foreground">
          {[plan.title && plan.service, plan.timezone.replaceAll('_', ' ')]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </header>
      {(
        ['series', 'season', 'theme', 'speaker', 'worshipLeader', 'opening', 'reading'] as const
      ).map((field) => (
        <dl key={field}>
          <dt className="text-caption text-subtle-foreground">{t(field)}</dt>
          <dd className="text-body-sm">{fields[field] || '—'}</dd>
        </dl>
      ))}
      <Readiness service={service} />
    </article>
  );
}

function ServiceGrid(props: Pick<Props, 'overview' | 'planLink'> & { published: boolean }) {
  const t = useTranslations('Planner');
  const { plans, period } = props.overview;
  const [series, setSeries] = useState('');
  const [season, setSeason] = useState('');
  const filtered = plans.filter(
    (row) => (!series || series === row.series) && (!season || season === row.season),
  );
  const services = filtered
    .flatMap((plan) => plan.services.map((service) => ({ plan, service })))
    .toSorted(
      (a, b) =>
        a.plan.date.localeCompare(b.plan.date) || a.service.time.localeCompare(b.service.time),
    );
  return (
    <>
      <div className="flex flex-wrap gap-2">
        {(['series', 'season'] as const).map((field) => {
          const names = new Set(plans.flatMap((row) => (row[field] ? [row[field]] : [])));
          return (
            names.size > 0 && (
              <Field key={field} label={t(field)} className="w-full @md:w-52">
                <NativeSelect
                  value={field === 'series' ? series : season}
                  onChange={(event) => {
                    const set = field === 'series' ? setSeries : setSeason;
                    set(event.target.value);
                  }}
                >
                  <NativeSelectOption value="">{t('all')}</NativeSelectOption>
                  {[...names].map((name) => (
                    <NativeSelectOption key={name}>{name}</NativeSelectOption>
                  ))}
                </NativeSelect>
              </Field>
            )
          );
        })}
      </div>
      {services.length ? (
        <div className="grid gap-3 @md:grid-cols-2 @3xl:grid-cols-3 @6xl:grid-cols-4">
          {services.map(({ plan, service }) => (
            <ServiceColumn
              key={plan.id + service.serviceId}
              plan={plan}
              service={service}
              previous={plan.date < period.from}
              link={props.planLink({
                tab: plan.date < localDate(plan.timezone) ? 'past' : 'upcoming',
                page: 0,
                plan: plan.id,
                serviceId: service.serviceId,
                published: props.published,
              })}
            />
          ))}
        </div>
      ) : (
        <Empty className="py-12">
          <CalendarDaysIcon aria-hidden="true" />
          {t('empty_range')}
        </Empty>
      )}
    </>
  );
}

function Workloads(props: { people: Workload[]; period: Period }) {
  const t = useTranslations('Planner');
  const format = useFormatter();
  const weeks = periodLength(props.period) / 7;
  return (
    <section className="grid min-w-0 gap-1 border-t border-border pt-3">
      <h2 className="text-heading-3">{t('workload')}</h2>
      <p className="text-body-sm text-subtle-foreground">
        {t('workload_hint', { from: props.period.from, to: props.period.to })}
      </p>
      <ul className="divide-y divide-border">
        {props.people.map((person) => (
          <li
            className="grid items-baseline gap-1 py-2 @xl:grid-cols-[1fr_2fr_1fr]"
            key={person.userId}
          >
            <strong className="text-heading-4">{person.name || t('unnamed')}</strong>
            <span>
              {t('duty_counts', {
                assigned: person.assigned,
                pending: person.pending,
                accepted: person.accepted,
              })}
            </span>
            <span className="text-primary">
              {t('frequency', {
                days: person.dates.length,
                rate: format.number(person.dates.length / weeks, { maximumFractionDigits: 2 }),
              })}
            </span>
            {person.dates.length > 0 && (
              <span className="text-caption text-subtle-foreground @xl:col-span-3">
                {person.dates.join(' · ')}
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function OverviewWorkspace(props: Props) {
  const t = useTranslations('Planner');
  const { actions, overview } = props;
  const handleBatch = actions?.batch;
  const handleCopy = actions?.copy;
  const { plans, types, team } = overview;
  return (
    <div className="grid min-w-0 gap-3 pb-6 wrap-anywhere" data-private="">
      <WorkspacePageHeader
        heading={t('overview')}
        metadata={props.churchName}
        badge={<Badge variant="secondary">{t(actions ? 'draft' : 'published')}</Badge>}
      />
      <PeriodControls overview={overview} onPeriod={props.onPeriod} />
      {handleBatch && handleCopy && types.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <BatchDialog
            mode="repeat"
            overview={overview}
            onBatch={handleBatch}
            onPeriod={props.onPeriod}
          />
          {plans.length > 1 && <CopySelection plans={plans} onCopy={handleCopy} />}
          {team && team.roles.length > 0 && (
            <BatchDialog
              mode="rotate"
              overview={overview}
              onBatch={handleBatch}
              onPeriod={props.onPeriod}
            />
          )}
        </div>
      )}
      <ServiceGrid overview={overview} planLink={props.planLink} published={!actions} />
      {team && <Workloads people={team.people} period={overview.period} />}
    </div>
  );
}

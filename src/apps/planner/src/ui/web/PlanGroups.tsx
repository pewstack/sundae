import { Badge } from '@sundae/design-system/components/badge';
import { Button } from '@sundae/design-system/components/button';
import { cn } from '@sundae/design-system/lib/utils';
import { BanIcon, ChevronDownIcon, ChevronRightIcon, UsersIcon } from 'lucide-react';
import { useFormatter, useTranslations } from 'use-intl';
import type { PlannerActions, PlannerSnapshot, PlannerView, PlanSummary } from '../../contracts';
import { NewPlan } from './NewPlan';
import { SeriesArt } from './SeriesArt';
import type { PlanNavigation } from './usePlanNavigation';

const variants = {
  draft: 'secondary',
  published: 'published',
  unpublished_changes: 'warning',
} as const;

export function PlanStatus(props: { plan: PlanSummary }) {
  const t = useTranslations('Planner');
  const { publication, cancelled } = props.plan;
  return (
    <span className="flex flex-wrap gap-1">
      {publication && <Badge variant={variants[publication]}>{t(publication)}</Badge>}
      {cancelled && (
        <Badge variant="destructive">
          <BanIcon aria-hidden="true" />
          {t('cancelled')}
        </Badge>
      )}
    </span>
  );
}

function PlanRow(props: {
  plan: PlanSummary;
  name: string;
  showCoverage: boolean;
  showSeries: boolean;
  highlighted: boolean;
  columns: string;
  onOpen: () => void;
}) {
  const t = useTranslations('Planner');
  const format = useFormatter();
  const { plan, showCoverage, showSeries } = props;
  const name = plan.serviceName ?? props.name;
  const { coverage } = plan;
  return (
    <li>
      <Button
        id={`plan-${plan.id}`}
        data-preserve-workspace-scroll=""
        variant="ghost"
        className={cn(
          'relative grid w-full grid-cols-[1fr_auto] items-center justify-start gap-x-3 gap-y-1 px-3 py-1.5 text-start text-body-sm font-normal text-foreground @xl/results:gap-3',
          props.columns,
          props.highlighted &&
            'bg-accent before:absolute before:inset-y-0 before:start-0 before:w-1 before:rounded-s-sm before:bg-primary',
        )}
        onClick={props.onOpen}
      >
        {showSeries && (
          <span className="col-start-1 row-start-3 grid min-w-0 gap-0.5 text-caption text-subtle-foreground empty:hidden @xl/results:col-auto @xl/results:row-auto @xl/results:empty:block">
            {plan.series?.trim() && (
              <>
                <SeriesArt
                  series={plan.series}
                  className="hidden aspect-[3/1] size-auto w-full rounded-sm @xl/results:block"
                />
                {plan.series}
              </>
            )}
          </span>
        )}
        <span className="grid gap-0.5">
          <time className="font-semibold" dateTime={plan.date}>
            {format.dateTime(new Date(plan.date), {
              weekday: 'short',
              day: 'numeric',
              month: 'short',
              year: 'numeric',
              timeZone: 'UTC',
            })}
          </time>
          <span className="text-subtle-foreground" data-numeric>
            {plan.services.join(' · ')}
          </span>
        </span>
        <span className="col-start-1 grid min-w-0 gap-0.5 @xl/results:col-auto">
          <span className="font-medium">{plan.title || name}</span>
          {plan.title && name !== props.name && (
            <span className="text-caption text-subtle-foreground">{name}</span>
          )}
          {plan.theme && <span className="text-caption text-subtle-foreground">{plan.theme}</span>}
        </span>
        {showCoverage && (
          <span
            className="col-start-1 flex min-w-0 items-center gap-1.5 text-caption @xl/results:col-auto"
            data-numeric
          >
            {coverage && (
              <>
                <UsersIcon aria-hidden="true" />
                {coverage.required
                  ? t('coverage_count', { count: coverage.accepted, total: coverage.required })
                  : t('no_positions')}
              </>
            )}
          </span>
        )}
        <span className="col-start-1 @xl/results:col-auto">
          <PlanStatus plan={plan} />
        </span>
        <ChevronRightIcon
          className="col-start-2 row-start-1 text-subtle-foreground @xl/results:col-auto @xl/results:row-auto"
          aria-hidden="true"
        />
      </Button>
    </li>
  );
}

export function PlanGroups(props: {
  snapshot: PlannerSnapshot;
  view: PlannerView;
  canViewDrafts: boolean;
  canCreate: boolean;
  onSave: PlannerActions['change'];
  navigation: PlanNavigation;
}) {
  const t = useTranslations('Planner');
  const { plans, types, calendar } = props.snapshot;
  const groups = Map.groupBy(plans, (plan) => plan.serviceTypeId);
  const showCoverage = props.canViewDrafts && plans.some((plan) => plan.coverage);
  const showSeries = plans.some((plan) => plan.series?.trim());
  const withSeries = showCoverage
    ? '@xl/results:grid-cols-[1.4fr_1.2fr_1.3fr_0.9fr_1fr_1rem]'
    : '@xl/results:grid-cols-[1.4fr_1.2fr_1.5fr_1fr_1rem]';
  const withoutSeries = showCoverage
    ? '@xl/results:grid-cols-[1.2fr_1.5fr_1fr_1fr_1rem]'
    : '@xl/results:grid-cols-[1.2fr_1.5fr_1fr_1rem]';
  const columns = showSeries ? withSeries : withoutSeries;
  return (
    <div className="@container/results grid gap-5">
      {Array.from(groups, ([id, entries]) => {
        const type = types.find((entry) => entry.id === id);
        const name = type?.name ?? entries[0]?.serviceName ?? t('service_type');
        const expanded = !props.navigation.collapsed.includes(id);
        const group = `planner-group-${id}`;
        return (
          <section key={id}>
            <div className="flex items-center rounded-sm bg-accent px-1">
              <h2 className="min-w-0 flex-1">
                <Button
                  variant="ghost"
                  className="w-full justify-start gap-2 px-2 text-start text-heading-3 text-heading"
                  aria-expanded={expanded}
                  aria-controls={group}
                  onClick={() => {
                    props.navigation.toggle(id);
                  }}
                >
                  <ChevronDownIcon
                    aria-hidden="true"
                    className={expanded ? undefined : '-rotate-90'}
                  />
                  {name}
                </Button>
              </h2>
              {props.canCreate && type && (
                <NewPlan
                  compact
                  initial={type}
                  types={types}
                  day={props.view.day}
                  onSave={props.onSave}
                />
              )}
            </div>
            <div id={group} hidden={!expanded}>
              <div
                aria-hidden="true"
                className={cn(
                  'hidden gap-3 px-3 py-1.5 text-caption-bold text-subtle-foreground @xl/results:grid',
                  columns,
                )}
              >
                {showSeries && <span>{t('series_column')}</span>}
                <span>{t('date')}</span>
                <span>{t('plan_column')}</span>
                {showCoverage && <span>{t('team')}</span>}
                <span>{t('status_column')}</span>
              </div>
              <ul className="divide-y divide-border border-y border-border">
                {entries.map((plan) => (
                  <PlanRow
                    key={plan.id}
                    plan={plan}
                    name={name}
                    columns={columns}
                    showCoverage={showCoverage}
                    showSeries={showSeries}
                    highlighted={Boolean(
                      calendar?.agenda.some((entry) => entry.planId === plan.id),
                    )}
                    onOpen={() => {
                      props.navigation.open({ plan: plan.id, groupId: id, page: props.view.page });
                    }}
                  />
                ))}
              </ul>
            </div>
          </section>
        );
      })}
    </div>
  );
}

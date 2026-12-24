import { Badge } from '@sundae/design-system/components/badge';
import { Button } from '@sundae/design-system/components/button';
import { Empty } from '@sundae/design-system/components/empty';
import { WorkspacePageHeader } from '@sundae/design-system/components/workspace';
import { CalendarDaysIcon } from 'lucide-react';
import { useFormatter, useTranslations } from 'use-intl';
import type { OverviewActions, Period, PlannerView, Workload } from '../../contracts';
import { filteredPlans, periodLength } from '../../MultiWeek';
import { BatchDialog } from './BatchDialog';
import { CopySelection } from './CopySelection';
import type { OverviewFilters } from './OverviewControls';
import { OverviewControls } from './OverviewControls';
import { OverviewMatrix } from './OverviewMatrix';
import { useOverviewNavigation } from './useOverviewNavigation';

type Props = OverviewFilters & {
  churchName: string;
  actions?: OverviewActions;
  onColumn: (id: string) => void;
  planLink: (view: PlannerView) => string;
};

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

function OverviewActionsBar(props: Props & { actions: OverviewActions }) {
  const { period, team, plans } = props.overview;
  const { batch: handleBatch } = props.actions;
  // Comparison and display filters never change the selected period for writes.
  const current = plans.filter(
    (plan) =>
      plan.date >= period.from &&
      plan.date <= period.to &&
      (!period.serviceTypeId || period.serviceTypeId === plan.serviceTypeId),
  );
  return (
    <div className="flex flex-wrap items-center justify-end gap-2 @max-xl:[&>output]:order-last @max-xl:[&>output]:basis-full">
      {current.length > 1 && (
        <CopySelection
          plans={current}
          actions={props.actions}
          enabled={Boolean(props.overview.canCopy)}
        />
      )}
      {team && team.roles.length > 0 && (
        <BatchDialog
          mode="rotate"
          overview={props.overview}
          onBatch={handleBatch}
          onPeriod={props.onPeriod}
        />
      )}
      <BatchDialog
        mode="repeat"
        overview={props.overview}
        onBatch={handleBatch}
        onPeriod={(next, compare) => {
          props.onPeriod(next, compare, {});
        }}
      />
    </div>
  );
}

export function OverviewWorkspace(props: Props) {
  const t = useTranslations('Planner');
  const { actions, overview } = props;
  const { plans, types, compare, period } = overview;
  const { series, season, column } = props.view ?? {};
  const team = actions && overview.team;
  const filtered = filteredPlans(plans, props.view);
  const navigation = useOverviewNavigation({
    plans: filtered,
    columns: overview.columns,
    column,
    onColumn: props.onColumn,
  });
  const hasFilter = Boolean(series ?? season ?? period.serviceTypeId);
  return (
    <div className="@container grid min-w-0 grid-cols-1 gap-2 pb-6 wrap-anywhere" data-private="">
      <WorkspacePageHeader
        heading={t('overview')}
        className="@max-xl:flex-col @max-xl:items-stretch"
        badge={
          <Badge variant={actions ? 'secondary' : 'published'}>
            {t(actions ? 'drafts' : 'published')}
          </Badge>
        }
        actions={actions && types.length > 0 && <OverviewActionsBar {...props} actions={actions} />}
      >
        <span className="order-last w-full text-body-sm text-subtle-foreground @max-xl:hidden @4xl:order-none @4xl:w-auto @4xl:border-s @4xl:border-border @4xl:ps-4">
          {props.churchName}
        </span>
      </WorkspacePageHeader>
      <OverviewControls
        {...props}
        coordinator={Boolean(team)}
        rows={navigation.rows}
        onToggle={navigation.handleToggle}
      />
      {filtered.length ? (
        <OverviewMatrix
          navigation={navigation}
          count={filtered.length}
          coordinator={Boolean(team)}
          planLink={props.planLink}
          published={!actions}
          returnTo={{ type: 'overview', ...period, compare, series, season, column }}
        />
      ) : (
        <Empty className="py-12">
          <CalendarDaysIcon aria-hidden="true" />
          <h2 className="text-heading-3">{t(hasFilter ? 'no_results' : 'empty_range')}</h2>
          {period.serviceTypeId && !series && !season && (
            <Button
              variant="link"
              onClick={() => {
                props.onPeriod({ from: period.from, to: period.to }, compare, {});
              }}
            >
              {t('clear_filters')}
            </Button>
          )}
        </Empty>
      )}
      {team && <Workloads people={team.people} period={period} />}
    </div>
  );
}

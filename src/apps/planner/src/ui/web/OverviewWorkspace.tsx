import { Badge } from '@sundae/design-system/components/badge';
import { Button } from '@sundae/design-system/components/button';
import { Empty } from '@sundae/design-system/components/empty';
import { WorkspacePageHeader } from '@sundae/design-system/components/workspace';
import { CalendarDaysIcon } from 'lucide-react';
import { useState } from 'react';
import { useFormatter, useTranslations } from 'use-intl';
import type { OverviewActions, Period, PlannerView, Workload } from '../../contracts';
import { filteredPlans, periodLength } from '../../MultiWeek';
import { mayAssign } from '../../permissions';
import type { PlannerRights } from '../../permissions';
import { AutomaticDialog } from './AutomaticDialog';
import { BatchDialog } from './BatchDialog';
import { CopySelection } from './CopySelection';
import { MailingDialog } from './MailingDialog';
import { CreationWorkspace, NewPlan } from './NewPlan';
import type { OverviewFilters } from './OverviewControls';
import { OverviewControls } from './OverviewControls';
import { OverviewMatrix } from './OverviewMatrix';
import { ServicesTabs } from './ServicesTabs';
import { useOverviewNavigation } from './useOverviewNavigation';

type Props = OverviewFilters & {
  rights: PlannerRights;
  churchName: string;
  actions?: OverviewActions;
  onColumn: (id: string) => void;
  onNavigate?: (view: PlannerView) => void;
  planLink: (view: PlannerView) => string;
};

function WorkloadDetails(props: { label: string; children: () => React.ReactNode }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <details
      onToggle={(event) => {
        setExpanded(event.currentTarget.open);
      }}
    >
      <summary className="cursor-pointer text-label text-primary">{props.label}</summary>
      {expanded && props.children()}
    </details>
  );
}

function Workloads(props: { people: Workload[]; period: Period }) {
  const t = useTranslations('Planner');
  const format = useFormatter();
  const weeks = periodLength(props.period) / 7;
  const active = props.people.filter((person) => person.dates.length > 0);
  const inactive = props.people.filter((person) => !person.dates.length);
  return (
    <section className="grid min-w-0 gap-1 border-t border-border pt-3">
      <h2 className="text-heading-3">{t('workload')}</h2>
      <p className="text-body-sm text-subtle-foreground">
        {t('workload_hint', { from: props.period.from, to: props.period.to })}
      </p>
      <ul className="divide-y divide-border">
        {active.map((person) => (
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
            <div className="text-caption text-subtle-foreground @xl:col-span-3">
              {person.dates.length > 3 ? (
                <WorkloadDetails label={t('workload_dates', { name: person.name || t('unnamed') })}>
                  {() => person.dates.join(' · ')}
                </WorkloadDetails>
              ) : (
                person.dates.join(' · ')
              )}
            </div>
          </li>
        ))}
      </ul>
      {inactive.length > 0 && (
        <WorkloadDetails label={t('without_assignments', { count: inactive.length })}>
          {() => (
            <ul className="grid gap-1 py-2 text-body-sm @xl:grid-cols-3">
              {inactive.map((person) => (
                <li key={person.userId}>{person.name || t('unnamed')}</li>
              ))}
            </ul>
          )}
        </WorkloadDetails>
      )}
    </section>
  );
}

function OverviewActionsBar(props: Props & { actions: OverviewActions }) {
  const { period, team, plans } = props.overview;
  const { batch: handleBatch } = props.actions;
  const initial =
    props.overview.types.find((type) => type.id === period.serviceTypeId) ??
    props.overview.types[0];
  // Rotations and copies use the full period. Messages and suggestions use the filtered dates.
  const current = plans.filter(
    (plan) =>
      plan.date >= period.from &&
      plan.date <= period.to &&
      (!period.serviceTypeId || period.serviceTypeId === plan.serviceTypeId),
  );
  const selectedPlans = filteredPlans(current, props.view).flatMap((row) =>
    row.draft && !row.cancelled
      ? [
          {
            id: row.id,
            version: row.draft.version,
            title: row.title || row.service,
            date: row.date,
          },
        ]
      : [],
  );
  return (
    <div className="flex flex-wrap items-center justify-end gap-2 @max-xl:[&>output]:order-last @max-xl:[&>output]:basis-full">
      {props.actions.automatic &&
        team?.roles.some((role) => role.teamId) &&
        mayAssign(props.rights) &&
        selectedPlans.length > 0 && (
          <AutomaticDialog
            action={props.actions.automatic}
            roles={team.roles}
            plans={selectedPlans}
          />
        )}
      {props.actions.mailing && selectedPlans.length > 0 && (
        <MailingDialog
          teams={team?.messageTeams}
          actions={props.actions.mailing}
          custom={props.rights.canSendRequests}
          plans={selectedPlans}
        />
      )}
      {props.rights.canEditOrder && current.length > 1 && (
        <CopySelection
          plans={current}
          actions={props.actions}
          enabled={Boolean(props.overview.canCopy)}
        />
      )}
      {team && mayAssign(props.rights) && (
        <BatchDialog overview={props.overview} onBatch={handleBatch} />
      )}
      {props.rights.canCreate && initial && (
        <NewPlan multiple initial={initial} day={period.from} />
      )}
    </div>
  );
}

function Comparison(props: Props) {
  const t = useTranslations('Planner');
  const { actions, overview } = props;
  const { plans, types, compare, period } = overview;
  const { series, season, column } = props.view ?? {};
  const { canViewDrafts, canViewTeam } = props.rights;
  const team = canViewTeam && overview.team;
  const filtered = filteredPlans(plans, props.view);
  const navigation = useOverviewNavigation({
    plans: filtered,
    columns: overview.columns,
    column,
    onColumn: props.onColumn,
  });
  const handleCreate = actions?.create;
  const initial = types.find((type) => type.id === period.serviceTypeId) ?? types[0];
  const hasFilter = Boolean(series ?? season ?? period.serviceTypeId);
  return (
    <div
      className="@container/overview grid min-w-0 grid-cols-1 gap-2 pb-6 wrap-anywhere"
      data-private=""
    >
      <WorkspacePageHeader
        heading={t('services')}
        className="@max-xl:flex-col @max-xl:items-stretch"
        badge={
          <Badge variant={canViewDrafts ? 'secondary' : 'published'}>
            {t(canViewDrafts ? 'drafts' : 'published')}
          </Badge>
        }
        actions={
          initial &&
          props.rights.canCreate &&
          handleCreate && <NewPlan initial={initial} day={period.from} />
        }
      />
      <ServicesTabs
        view="overview"
        types={types}
        serviceTypeId={period.serviceTypeId}
        onType={(serviceTypeId) => {
          props.onPeriod({ ...period, serviceTypeId }, compare);
        }}
        onView={(layout) => {
          if (layout !== 'overview') {
            props.onNavigate?.({
              tab: 'upcoming',
              page: 0,
              serviceTypeId: period.serviceTypeId,
              layout,
            });
          }
        }}
      >
        <div className="grid min-w-0 grid-cols-1 gap-2 pt-2">
          {actions && types.length > 0 && <OverviewActionsBar {...props} actions={actions} />}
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
              published={!canViewDrafts}
              canEditOrder={props.rights.canEditOrder}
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
      </ServicesTabs>
    </div>
  );
}

export function OverviewWorkspace(props: Props) {
  return (
    <CreationWorkspace
      types={props.overview.types}
      draft={props.rights.canCreate ? props.actions?.draft : undefined}
      onRepeat={props.actions?.batch}
      onSave={props.actions?.create}
      onPeriod={(period) => {
        props.onPeriod(period, false, {});
      }}
    >
      <Comparison {...props} />
    </CreationWorkspace>
  );
}

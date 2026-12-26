import { Badge } from '@sundae/design-system/components/badge';
import { Button } from '@sundae/design-system/components/button';
import { Empty } from '@sundae/design-system/components/empty';
import { WorkspacePageHeader } from '@sundae/design-system/components/workspace';
import { CalendarDaysIcon } from 'lucide-react';
import { useState } from 'react';
import { useFormatter, useTranslations } from 'use-intl';
import type {
  OverviewActions,
  PresetAction,
  OverviewSummary,
  Period,
  PlannerView,
  Workload,
} from '../../contracts';
import { selectablePlans, selectionLimit } from '../../contracts';
import { filteredPlans, periodLength } from '../../MultiWeek';
import { mayAssign } from '../../permissions';
import type { PlannerRights } from '../../permissions';
import { SavedViews } from './ComparisonPresets';
import { MatrixEditor } from './MatrixEditor';
import { CreationWorkspace, NewPlan } from './NewPlan';
import type { OverviewFilters } from './OverviewControls';
import { OverviewControls, PeriodNavigation } from './OverviewControls';
import { OverviewMatrix } from './OverviewMatrix';
import { OverviewSelection } from './OverviewSelection';
import { ServicesTabs } from './ServicesTabs';
import { useOverviewNavigation } from './useOverviewNavigation';

type Props = OverviewFilters & {
  rights: PlannerRights;
  churchName: string;
  actions?: OverviewActions;
  onPreset?: PresetAction;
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
      <summary className="min-h-control cursor-pointer content-center text-label text-primary">
        {props.label}
      </summary>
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

function planIdentity(plan: OverviewSummary) {
  return JSON.stringify([
    plan.id,
    plan.serviceTypeId,
    plan.date,
    plan.services.map((slot) => [slot.serviceId, slot.time]),
  ]);
}

function usePlanSelection(props: Props) {
  const { actions, overview, rights, view } = props;
  const [picked, setPicked] = useState(new Map<string, string>());
  const canRotate = mayAssign(rights) && Boolean(overview.team?.roles.length);
  const canMail = Boolean(actions?.mailing) && (rights.canSendRequests || rights.canRequestLed);
  const enabled = actions && (rights.canEditOrder || canRotate || canMail);
  const available = enabled ? selectablePlans(overview, view) : [];
  const selected = available.filter(
    (plan) => picked.has(plan.id) && picked.get(plan.id) === planIdentity(plan),
  );

  function clear() {
    setPicked(new Map());
  }

  // A refresh may move or cancel a plan. Never retain a hidden selection.
  if (selected.length !== picked.size) {
    clear();
  }

  function handleToggle(id: string) {
    const next = new Map(picked);
    const plan = available.find((row) => row.id === id);
    if (!next.delete(id) && plan && next.size < selectionLimit) {
      next.set(id, planIdentity(plan));
    }
    setPicked(next);
  }

  return {
    selection: {
      ids: [...picked.keys()],
      available: new Set(available.map((plan) => plan.id)),
      onToggle: handleToggle,
    },
    selected,
    available,
    clear,
  };
}

function EmptyComparison(props: OverviewFilters) {
  const t = useTranslations('Planner');
  const { period, compare } = props.overview;
  const { series, season } = props.view ?? {};
  const hasFilter = Boolean(series ?? season ?? period.serviceTypeId);
  return (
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
  );
}

function editingAction(props: Props) {
  return props.overview.team && mayAssign(props.rights) ? props.actions?.matrix : undefined;
}

function Comparison(props: Props) {
  const t = useTranslations('Planner');
  const { actions, overview } = props;
  const { plans, types, compare, period } = overview;
  const { series, season, column, layoutId } = props.view ?? {};
  const { canViewDrafts, canViewTeam } = props.rights;
  const team = canViewTeam && overview.team;
  const filtered = filteredPlans(plans, props.view);
  const { selection, selected, available, clear } = usePlanSelection(props);
  const navigation = useOverviewNavigation({
    plans: filtered,
    initialRows: overview.views?.find((view) => view.id === layoutId)?.rows,
    columns: overview.columns,
    column,
    onColumn: props.onColumn,
  });
  const handleCreate = actions?.create;
  const initial = types.find((type) => type.id === period.serviceTypeId) ?? types[0];
  return (
    <div
      className="@container/overview grid min-w-0 grid-cols-1 gap-2 pb-6 wrap-anywhere"
      data-private=""
    >
      <WorkspacePageHeader
        heading={t('services')}
        className="[&>div:first-child]:flex-auto"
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
        range={<PeriodNavigation {...props} />}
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
          <OverviewControls
            {...props}
            coordinator={Boolean(team)}
            rows={navigation.rows}
            onToggle={navigation.handleToggle}
            views={
              props.onPreset && (
                <SavedViews
                  {...props}
                  onPreset={props.onPreset}
                  rows={navigation.rows}
                  onRows={navigation.handleRows}
                />
              )
            }
          >
            {actions && props.rights.canCreate && initial && (
              <NewPlan multiple initial={initial} day={period.from} />
            )}
          </OverviewControls>
          <MatrixEditor plans={available} action={editingAction(props)}>
            {actions && selected.length > 0 && (
              <OverviewSelection
                overview={overview}
                selected={selected}
                onPreset={props.onPreset}
                actions={actions}
                rights={props.rights}
                onClear={() => {
                  clear();
                  navigation.viewport.current?.focus({ preventScroll: true });
                }}
              />
            )}
            {filtered.length ? (
              <OverviewMatrix
                navigation={navigation}
                count={filtered.length}
                selection={selection}
                coordinator={Boolean(team)}
                planLink={props.planLink}
                published={!canViewDrafts}
                canEditOrder={props.rights.canEditOrder}
                returnTo={{
                  type: 'overview',
                  ...period,
                  compare,
                  series,
                  season,
                  column,
                  layoutId,
                }}
              />
            ) : (
              <EmptyComparison {...props} />
            )}
          </MatrixEditor>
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
      <Comparison
        key={JSON.stringify([
          props.overview.period,
          props.overview.compare,
          props.view?.layoutId,
          props.view?.series,
          props.view?.season,
        ])}
        {...props}
      />
    </CreationWorkspace>
  );
}

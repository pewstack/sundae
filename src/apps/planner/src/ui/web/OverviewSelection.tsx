import { Button } from '@sundae/design-system/components/button';
import { Popover, PopoverContent, PopoverTrigger } from '@sundae/design-system/components/popover';
import { ChevronDownIcon, XIcon } from 'lucide-react';
import { useFormatter, useTranslations } from 'use-intl';
import type { Overview, OverviewActions, PresetAction, SelectablePlan } from '../../contracts';
import { planTarget, selectionLimit } from '../../contracts';
import type { PlannerRights } from '../../permissions';
import { mayAssign } from '../../permissions';
import { AutomaticDialog } from './AutomaticDialog';
import { BatchDialog } from './BatchDialog';
import { TeamLineups } from './ComparisonPresets';
import { CopySelection } from './CopySelection';
import { MailingDialog } from './MailingDialog';

function SelectedDates(props: { plans: SelectablePlan[] }) {
  const format = useFormatter();
  const t = useTranslations('Planner');
  const { plans } = props;
  const years = new Set(plans.map((plan) => plan.date.slice(0, 4)));
  const dates = plans.map((plan) => {
    const day = format.dateTime(new Date(plan.date), {
      timeZone: 'UTC',
      day: 'numeric',
      month: 'short',
      year: years.size > 1 ? 'numeric' : undefined,
    });
    if (!plans.some((other) => other.id !== plan.id && other.date === plan.date)) {
      return day;
    }
    return [day, plan.service, plan.title, plan.services.map((slot) => slot.time).join(' / ')]
      .filter(Boolean)
      .join(' · ');
  });
  const count = t('plans_selected', { count: plans.length });
  const summary = `${format.list(dates)} · ${t('all_services')}`;
  const limit = plans.length === selectionLimit && t('selection_limit', { count: selectionLimit });
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          aria-label={count}
          className="min-w-0 px-0 py-0 text-accent-foreground @max-[11rem]/picked:underline"
        >
          <span className="grid min-w-0 text-start">
            <output className="text-label">{count}</output>
            <span className="truncate text-caption font-normal @max-[11rem]/picked:hidden">
              {limit || summary}
            </span>
          </span>
          <ChevronDownIcon className="@max-[11rem]/picked:hidden" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent aria-label={count} data-private="">
        {limit && <strong>{limit}</strong>}
        {summary}
      </PopoverContent>
    </Popover>
  );
}

export function OverviewSelection(props: {
  overview: Overview;
  selected: SelectablePlan[];
  rights: PlannerRights;
  actions: OverviewActions;
  onPreset?: PresetAction;
  onClear: () => void;
}) {
  const t = useTranslations('Planner');
  const { overview, selected, rights, actions } = props;
  const { team } = overview;
  const { batch: handleBatch } = actions;
  const roles = team?.roles.flatMap((role, index) => {
    const plans = selected
      .filter((plan) => plan.selection.roleIndexes?.includes(index))
      .map(planTarget);
    return plans.length ? [{ ...role, plans }] : [];
  });
  const plans = selected.map((plan) => ({
    ...planTarget(plan),
    date: plan.date,
    title: [plan.title, plan.service, plan.services.map((slot) => slot.time).join(' / ')]
      .filter(Boolean)
      .join(' · '),
  }));
  return (
    <section
      className="flex min-w-0 flex-wrap items-center gap-2 rounded-md bg-accent p-1"
      aria-label={t('plans_selected', { count: plans.length })}
    >
      <div className="@container/picked flex min-w-0 flex-1 basis-30 items-center gap-1">
        <Button
          variant="ghost"
          size="icon"
          onClick={props.onClear}
          title={t('clear_selection')}
          aria-label={t('clear_selection')}
        >
          <XIcon aria-hidden="true" />
        </Button>
        <SelectedDates plans={selected} />
      </div>
      <div
        key={JSON.stringify(selected.map((plan) => plan.id))}
        className="ms-auto flex min-w-0 flex-wrap items-center gap-2 empty:hidden"
      >
        {rights.canEditOrder && selected.length > 1 && (
          <CopySelection plans={selected} actions={actions} enabled={Boolean(overview.canCopy)} />
        )}
        {props.onPreset && team && mayAssign(rights) && (
          <TeamLineups team={team} selected={selected} onPreset={props.onPreset} />
        )}
        {actions.automatic && mayAssign(rights) && roles?.some((role) => role.teamId) && (
          <AutomaticDialog openingsOnly action={actions.automatic} roles={roles} plans={plans} />
        )}
        {mayAssign(rights) && roles && roles.length > 0 && (
          <BatchDialog overview={overview} roles={roles} onBatch={handleBatch} />
        )}
        {actions.mailing && (rights.canSendRequests || rights.canRequestLed) && (
          <MailingDialog
            reviewRequests
            teams={team?.messageTeams}
            actions={actions.mailing}
            custom={rights.canSendRequests}
            plans={plans}
          />
        )}
      </div>
    </section>
  );
}

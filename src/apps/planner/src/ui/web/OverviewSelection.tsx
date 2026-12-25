import { Button } from '@sundae/design-system/components/button';
import { XIcon } from 'lucide-react';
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
  return (
    <output className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
      <strong className="text-heading-3 text-accent-foreground">
        {t('plans_selected', { count: plans.length })}
      </strong>
      <span className="min-w-0 text-body-sm @lg/overview:border-s @lg/overview:border-border @lg/overview:ps-3">
        {format.list(dates)} · {t('all_services')}
      </span>
      {plans.length === selectionLimit && (
        <span className="text-caption">{t('selection_limit', { count: selectionLimit })}</span>
      )}
    </output>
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
      .filter((plan) => plan.draft.roleIndexes?.includes(index))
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
      className="flex min-w-0 flex-wrap items-center gap-2 rounded-md bg-accent px-3 py-2 @lg/overview:px-4 @lg/overview:py-3"
      aria-label={t('plans_selected', { count: plans.length })}
    >
      <div className="flex min-w-0 flex-auto items-center justify-between gap-1 @lg/overview:justify-start">
        <SelectedDates plans={selected} />
        <Button
          variant="ghost"
          size="icon"
          onClick={props.onClear}
          title={t('clear_selection')}
          aria-label={t('clear_selection')}
        >
          <XIcon aria-hidden="true" />
        </Button>
      </div>
      <div
        key={JSON.stringify(selected.map((plan) => plan.id))}
        className="flex min-w-0 flex-wrap items-center gap-2 @max-lg/overview:w-full @max-lg/overview:[&>button:not([data-size=icon])]:grow"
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

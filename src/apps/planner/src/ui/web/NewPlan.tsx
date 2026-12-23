import { Button } from '@sundae/design-system/components/button';
import { PlusIcon } from 'lucide-react';
import { useTranslations } from 'use-intl';
import type { PlannerActions, ServiceType } from '../../contracts';
import { ChangeDialog } from './ChangeDialog';
import { newPlan } from './PlanFields';

export function NewPlan(props: {
  initial: ServiceType;
  types: ServiceType[];
  day?: string;
  compact?: boolean;
  onSave: PlannerActions['change'];
}) {
  const t = useTranslations('Planner');
  const label = t('new_named_plan', { name: props.initial.name });
  return (
    <ChangeDialog
      title={t('new_plan')}
      hint={t('plan_hint')}
      submit={t('save_plan')}
      create={() => {
        const plan = newPlan(props.initial);
        return { type: 'plan', plan: { ...plan, date: props.day ?? plan.date } };
      }}
      types={props.types}
      onSave={props.onSave}
    >
      {props.compact ? (
        <Button size="icon" variant="ghost" aria-label={label} title={label}>
          <PlusIcon aria-hidden="true" />
        </Button>
      ) : (
        <Button>
          <PlusIcon aria-hidden="true" />
          {t('new_plan')}
        </Button>
      )}
    </ChangeDialog>
  );
}

import { Checkbox } from '@sundae/design-system/components/checkbox';
import { Label } from '@sundae/design-system/components/label';
import { useState } from 'react';
import type { Plan } from '../../contracts';
import { selectionLimit } from '../../contracts';

export type DatedPlan = Pick<Plan, 'id' | 'version' | 'date' | 'title'>;

function label(plan: DatedPlan) {
  return [plan.date, plan.title].filter(Boolean).join(' · ');
}

export function usePlanDates(plans: DatedPlan[]) {
  const [selected, setSelected] = useState(() =>
    plans.slice(0, selectionLimit).map((row) => row.id),
  );
  const targets = plans
    .filter((row) => plans.length === 1 || selected.includes(row.id))
    .map(({ id, version }) => ({ id, version }));
  const dates =
    plans.length === 1 && plans[0] ? (
      <p>{label(plans[0])}</p>
    ) : (
      <div className="grid max-h-56 gap-2 overflow-auto p-1">
        {plans.map((row) => (
          <Label key={row.id} className="py-1">
            <Checkbox
              checked={selected.includes(row.id)}
              disabled={!selected.includes(row.id) && selected.length >= selectionLimit}
              onCheckedChange={(checked) => {
                setSelected(
                  checked ? [...selected, row.id] : selected.filter((id) => id !== row.id),
                );
              }}
            />
            {label(row)}
          </Label>
        ))}
      </div>
    );
  return { dates, targets };
}

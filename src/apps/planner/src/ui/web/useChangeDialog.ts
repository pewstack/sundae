import { useState } from 'react';
import type { PlannerActions, PlannerChange } from '../../contracts';

export function useChangeDialog<T>(options: {
  onSave: PlannerActions['change'];
  planVersion?: number;
}) {
  const [value, setValue] = useState<T>();
  const [saving, setSaving] = useState(false);
  const [submittedVersion, setSubmittedVersion] = useState<number>();

  // A successful save can arrive before the refreshed plan. Keep the dialog
  // open until the next editor or preview will see a newer version.
  if (
    submittedVersion !== undefined &&
    options.planVersion !== undefined &&
    options.planVersion > submittedVersion
  ) {
    setValue(undefined);
    setSubmittedVersion(undefined);
  }

  async function save(change: PlannerChange) {
    setSaving(true);
    const result = await options.onSave(change);
    setSaving(false);
    if (result === 'ok') {
      const target = change.type === 'plan' ? change.plan : change;
      if (options.planVersion !== undefined && 'version' in target) {
        setSubmittedVersion(target.version);
      } else {
        setValue(undefined);
      }
    }
    return result;
  }

  return { value, setValue, pending: saving || submittedVersion !== undefined, save };
}

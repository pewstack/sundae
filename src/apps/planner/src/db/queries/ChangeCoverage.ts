import { and, eq } from 'drizzle-orm';
import type { PlanTime } from '../../contracts';
import type { LeaderOrder } from '../../Volunteers';
import { dutyScopeError } from '../../Volunteers';
import { plannerPositionTable as position } from '../index';
import type { coverageServices } from './Coverage';
import type { ChurchScope, PositionRow } from './Volunteers';

type PositionChange = {
  id: string;
  values: Partial<PositionRow>;
  insert?: PositionRow;
  remaining: PositionRow;
};

// Plan the split before writing so a multi-position edit can validate every seat first.
export function prepareCoverage(options: {
  draft: { times: PlanTime[]; order: LeaderOrder };
  row: PositionRow;
  positions: PositionRow[];
  coverage: ReturnType<typeof coverageServices> | undefined;
  values: Partial<PositionRow>;
}) {
  const { draft, row, positions, coverage, values } = options;
  const changes = { ...coverage?.services, ...values };
  const change: PositionChange = { id: row.id, values: changes, remaining: { ...row, ...changes } };
  if (!coverage) {
    return change;
  }
  const { order } = draft;
  const error = dutyScopeError({ order, positions, ...coverage });
  // Keep the original request and acceptance without inheriting any remaining calls.
  const past = coverage.past && {
    ...coverage.past,
    calls: Object.fromEntries(
      draft.times.filter((slot) => slot.kind !== 'service').map((slot) => [slot.id, false]),
    ),
    attendance: null,
    substitute: null,
  };
  if (error === 'position_in_use' && past && values.status !== 'accepted') {
    // A past leader keeps the original ID. A link spanning both parts blocks the split.
    const linked = { ...row, ...past };
    const conflict = dutyScopeError({ order, positions, next: linked, past: coverage.services });
    if (conflict) {
      return conflict;
    }
    const remaining = { ...change.remaining, id: crypto.randomUUID() };
    return { id: row.id, values: past, insert: remaining, remaining };
  }
  if (error) {
    return error;
  }
  if (past) {
    change.insert = { ...row, ...past, id: crypto.randomUUID() };
  }
  return change;
}

export async function saveCoverage(scope: ChurchScope, change: PositionChange) {
  const { db, churchId } = scope;
  await db
    .update(position)
    .set(change.values)
    .where(and(eq(position.churchId, churchId), eq(position.id, change.id)));
  if (change.insert) {
    await db.insert(position).values(change.insert);
  }
  return change.remaining;
}

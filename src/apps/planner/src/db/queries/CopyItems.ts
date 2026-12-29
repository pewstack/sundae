import type { Database } from '@sundae/libs/db';
import { and, eq, inArray, or, sql } from 'drizzle-orm';
import type { PlannerResult } from '../../contracts';
import { appendSelection } from '../../MultiWeek';
import { revisionIds } from '../../Order';
import { permitsType } from '../../permissions';
import type { PlannerRights } from '../../permissions';
import { copyItemsSchema } from '../../validations';
import { validLeaders } from '../../Volunteers';
import { plannerPlanTable as plan } from '../index';
import { currentRights, planFilter } from './Access';
import type { Scope } from './Music';
import { reusableOrder } from './Music';
import { scheduleSlots } from './Slots';
import { lockPlanAccess, positionsFor } from './Volunteers';

export async function copyItems(options: {
  db: Database;
  churchId: string;
  userId: string;
  rights: PlannerRights;
  songs?: Scope['songs'];
  input: unknown;
}): Promise<PlannerResult> {
  if (!options.rights.canEditOrder) {
    return 'unavailable';
  }
  const parsed = copyItemsSchema.safeParse(options.input);
  if (!parsed.success || parsed.data.source.id === parsed.data.destination.id) {
    return 'invalid';
  }
  const { source, destination, items } = parsed.data;
  const { churchId, userId, songs } = options;
  return await options.db.transaction(async (db) => {
    const rows = await db
      .select()
      .from(plan)
      .where(
        and(
          eq(plan.churchId, churchId),
          planFilter(await currentRights({ ...options, db })),
          eq(plan.archived, false),
          eq(plan.cancelled, false),
          or(
            eq(plan.id, source.id),
            sql`EXISTS (SELECT FROM (${scheduleSlots}) duties
              WHERE service_id IS NOT NULL AND starts_at > clock_timestamp())`,
          ),
          inArray(plan.id, [source.id, destination.id]),
        ),
      )
      .orderBy(plan.id)
      .for('update');
    const rights = await currentRights({ ...options, db });
    if (!rights.canEditOrder || rows.some((row) => !permitsType(rights, row.serviceTypeId))) {
      return 'unavailable';
    }
    const from = rows.find((row) => row.id === source.id && row.version === source.version);
    const to = rows.find((row) => row.id === destination.id && row.version === destination.version);
    if (!from || !to) {
      return 'conflict';
    }
    const scope = await lockPlanAccess({ db, churchId, songs, userId });
    if (
      !scope?.rights.canEditOrder ||
      rows.some((row) => !permitsType(scope.rights, row.serviceTypeId))
    ) {
      return 'unavailable';
    }
    const selected = {
      ...from.order,
      items: from.order.items.filter((item) => items.includes(item.id)),
    };
    if (selected.items.length !== items.length) {
      return 'invalid_order';
    }
    const allowed = await reusableOrder(scope, selected);
    if (revisionIds(allowed).length !== revisionIds(selected).length) {
      return 'invalid_chart';
    }
    const positions = await positionsFor(scope, to.id);
    const copy = appendSelection(
      { ...from, order: allowed, positions: await positionsFor(scope, from.id) },
      { ...to, positions },
    );
    if (!copy || !validLeaders(copy, positions)) {
      return 'copy_mismatch';
    }
    const { media, ...order } = copy;
    await db
      .update(plan)
      .set({ order, media, version: to.version + 1 })
      .where(and(eq(plan.churchId, churchId), eq(plan.id, to.id)));
    return 'ok';
  });
}

import type { Database } from '@sundae/libs/db';
import { and, eq, inArray, sql } from 'drizzle-orm';
import type { BatchReview, PlannerResult, PlanTime, Recurrence } from '../../contracts';
import { recurrenceDates } from '../../MultiWeek';
import { copySchedule } from '../../Order';
import { permitsType, mayAssign } from '../../permissions';
import type { PlannerRights } from '../../permissions';
import { batchSchema } from '../../validations';
import {
  plannerPlanTable as plan,
  plannerPositionTable as position,
  plannerServiceTypeTable as service,
} from '../index';
import { currentRights } from './Access';
import { digest } from './Digest';
import { draftBasis, prepareDraft } from './Draft';
import type { Scope } from './Music';
import { rotate } from './Rotation';

type ScopeWithReview = Scope & { rights: PlannerRights; fingerprint?: string };

async function clockError(
  scope: Scope,
  schedule: { dates: string[]; times: PlanTime[]; timezone: string },
) {
  if (!schedule.dates.length) {
    return null;
  }
  const { dates, times, timezone } = schedule;
  const result = await scope.db.execute(sql`
    WITH slots AS (
      SELECT day::date + (slot->>'dayOffset')::int + (slot->>'time')::time AS wall,
        slot->>'kind' AS kind
      FROM jsonb_array_elements_text(${JSON.stringify(dates)}::jsonb) AS day,
           jsonb_array_elements(${JSON.stringify(times)}::jsonb) AS slot
    )
    SELECT bool_or((wall AT TIME ZONE ${timezone}) AT TIME ZONE ${timezone} <> wall) AS gap,
           bool_or(kind = 'service' AND wall AT TIME ZONE ${timezone} <= CURRENT_TIMESTAMP) AS past
    FROM slots
  `);
  if (result.rows[0]?.gap) {
    return 'invalid_time';
  }
  return result.rows[0]?.past ? 'invalid_range' : null;
}

async function insertDrafts(
  scope: Scope,
  options: {
    input: Recurrence;
    pending: string[];
    timezone: string;
    venue: string;
    schedule: Parameters<typeof copySchedule>[0];
  },
) {
  const { db, churchId } = scope;
  const { input, pending, timezone, venue, schedule } = options;
  const { serviceTypeId, series, season, lessons } = input;
  // UUID remapping preserves the schedule size. Target one MiB of copies per
  // statement, or one larger schedule, within the same transaction.
  const bytes = new TextEncoder().encode(JSON.stringify(schedule)).byteLength;
  const size = Math.max(1, Math.floor((1024 * 1024) / bytes));
  for (let offset = 0; offset < pending.length; offset += size) {
    const drafts = pending.slice(offset, offset + size).map((date) => ({
      id: crypto.randomUUID(),
      churchId,
      date,
      serviceTypeId,
      series,
      season,
      timezone,
      venue,
      title: input.draft?.plan.title ?? '',
      speaker: input.draft?.plan.speaker,
      worshipLeader: input.draft?.plan.worshipLeader,
      theme: input.draft?.plan.theme ?? '',
      scripture: input.draft?.plan.scripture ?? '',
      notes: input.draft?.plan.notes ?? '',
      ...lessons?.[date],
      ...copySchedule(schedule),
    }));
    // oxlint-disable-next-line no-await-in-loop -- Keep only one group of serialized orders in flight.
    await db.insert(plan).values(drafts.map(({ positions: _positions, ...row }) => row));
    const slots = drafts.flatMap((draft) =>
      draft.positions.map((row) => ({ ...row, churchId, planId: draft.id })),
    );
    if (slots.length) {
      // oxlint-disable-next-line no-await-in-loop -- Positions reference the plans just inserted.
      await db.insert(position).values(slots);
    }
  }
}

async function repeat(
  scope: ScopeWithReview,
  input: Recurrence,
): Promise<BatchReview | PlannerResult> {
  const { db, churchId } = scope;
  const { serviceTypeId, templateId } = input;
  const dates = recurrenceDates(input);
  if (!dates.length) {
    return 'invalid_range';
  }
  // Serialize batches for a service type before checking dates, including retries.
  const [type] = await db
    .select()
    .from(service)
    .where(and(eq(service.churchId, churchId), eq(service.id, serviceTypeId)))
    // Team edits may add a foreign key to this type while a batch waits for their roster.
    .for('no key update');
  if (!type) {
    return 'unavailable';
  }
  const { draft } = input;
  if (draft && (draft.plan.date !== input.first || templateId)) {
    return 'invalid';
  }
  const base = draft
    ? await prepareDraft(scope, { type, ...draft })
    : await draftBasis(
        scope,
        type,
        templateId ? { kind: 'template', id: templateId } : { kind: 'blank' },
      );
  if (typeof base === 'string') {
    return !draft && base === 'conflict' ? 'unavailable' : base;
  }
  const { timezone, venue, manual, schedule } = base;
  const { times } = schedule;
  const existing = await db
    .select({ date: plan.date })
    .from(plan)
    .where(
      and(
        eq(plan.churchId, churchId),
        eq(plan.serviceTypeId, serviceTypeId),
        inArray(plan.date, dates),
      ),
    );
  const taken = new Set(existing.map((row) => row.date));
  const pending = dates.filter((date) => !taken.has(date));
  const error = await clockError(scope, { dates: pending, times, timezone });
  if (error) {
    return error;
  }
  const { lessons, ...rule } = input;
  const review: BatchReview = {
    fingerprint: await digest(JSON.stringify([churchId, rule, base.fingerprint, pending])),
    schedule: { timezone, venue, times, manual },
    dates: dates.map((date) => ({ date, skip: taken.has(date) ? 'duplicate_date' : undefined })),
  };
  if (scope.fingerprint === undefined) {
    return review;
  }
  if (scope.fingerprint !== review.fingerprint || !pending.length) {
    return 'conflict';
  }
  if (Object.keys(lessons ?? {}).some((day) => !pending.includes(day))) {
    return 'invalid';
  }
  await insertDrafts(scope, {
    input,
    pending,
    timezone,
    venue,
    schedule,
  });
  return 'ok';
}

export async function planBatch(options: {
  db: Database;
  churchId: string;
  userId?: string;
  rights: PlannerRights;
  coordinatorId?: string;
  upcomingServicesOnly?: boolean;
  songs?: Scope['songs'];
  input: unknown;
  fingerprint?: string;
}): Promise<BatchReview | PlannerResult> {
  if (!options.rights.canViewDrafts) {
    return 'unavailable';
  }
  const parsed = batchSchema.safeParse(options.input);
  if (!parsed.success) {
    return 'invalid';
  }
  const { data } = parsed;
  const rights = await currentRights(options);
  if (!rights.canViewDrafts || !permitsType(rights, data.serviceTypeId)) {
    return 'unavailable';
  }
  if (data.type === 'repeat' ? !rights.canCreate : !mayAssign(rights)) {
    return 'unavailable';
  }
  return await options.db.transaction(async (db) => {
    const scope = {
      db,
      churchId: options.churchId,
      songs: options.songs,
      rights,
      fingerprint: options.fingerprint,
    };
    if (data.type === 'repeat') {
      return await repeat(scope, data);
    }
    return options.coordinatorId
      ? await rotate(
          {
            ...scope,
            coordinatorId: options.coordinatorId,
            upcomingServicesOnly: options.upcomingServicesOnly,
          },
          data,
        )
      : 'unavailable';
  });
}

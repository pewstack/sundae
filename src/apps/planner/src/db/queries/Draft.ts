import type { Database } from '@sundae/libs/db';
import { and, desc, eq } from 'drizzle-orm';
import type {
  CallRules,
  DraftBasis,
  DraftOptions,
  DraftRequest,
  DraftSource,
  PlanEdit,
  ServiceType,
} from '../../contracts';
import { reconcileOrder, revisionIds, validOrderScope } from '../../Order';
import { permitsType } from '../../permissions';
import type { PlannerRights } from '../../permissions';
import { chronological, dateAtOffset, localDate } from '../../Schedule';
import { draftRequestSchema } from '../../validations';
import { validDuties } from '../../Volunteers';
import {
  plannerPlanTable as plan,
  plannerServiceTypeTable as service,
  plannerTemplateTable as template,
} from '../index';
import { currentRights, planFilter } from './Access';
import { digest } from './Digest';
import { draftPositions } from './Ministries';
import type { Scope } from './Music';
import { reusableOrder } from './Music';
import { definition, positionsFor } from './Volunteers';

async function readSource(
  scope: Scope & { rights: PlannerRights },
  type: ServiceType,
  source: DraftSource,
) {
  const { db, churchId } = scope;
  if (source.kind === 'previous') {
    const [row] = await db
      .select()
      .from(plan)
      .where(
        and(
          eq(plan.churchId, churchId),
          eq(plan.serviceTypeId, type.id),
          planFilter(scope.rights),
          scope.rights.canViewArchives ? undefined : eq(plan.archived, false),
          eq(plan.id, source.id),
          eq(plan.version, source.version),
        ),
      )
      .for('share');
    if (!row) {
      return null;
    }
    const positions = await positionsFor(scope, row.id);
    const { title, theme, series, season, speaker, worshipLeader, scripture, notes } = row;
    return {
      ...row,
      details: {
        title,
        theme,
        series,
        season,
        speaker,
        worshipLeader,
        scripture,
        notes,
      },
      positions: positions.map(definition),
    };
  }
  if (source.kind === 'template') {
    const [row] = await db
      .select()
      .from(template)
      .where(
        and(
          eq(template.churchId, churchId),
          eq(template.serviceTypeId, type.id),
          eq(template.id, source.id),
        ),
      )
      .for('share');
    return row;
  }
  return {
    media: [],
    timezone: type.timezone,
    venue: type.venue,
    times: [
      {
        id: type.id,
        kind: 'service' as const,
        dayOffset: 0,
        time: type.time,
        label: '',
      },
    ],
    order: { items: [], targetMinutes: null },
    teamCalls: {},
    positions: undefined,
  };
}

// Read the same definitions under lock for the preview, single insert and batch review.
export async function draftBasis(
  scope: Scope & { rights: PlannerRights },
  type: ServiceType,
  source: DraftSource,
) {
  const base = await readSource(scope, type, source);
  if (!base) {
    return 'conflict' as const;
  }
  const { times, timezone, venue, teamCalls, media } = base;
  const order = await reusableOrder(scope, base.order);
  if (!validOrderScope(order, times)) {
    return 'invalid_order' as const;
  }
  const positions = await draftPositions(scope, {
    serviceTypeId: type.id,
    positions: base.positions,
  });
  if (typeof positions === 'string') {
    return positions;
  }
  // Default ministry seats receive fresh IDs on every read.
  const definitions = base.positions ?? positions.map(({ id: _id, ...fields }) => fields);
  const fingerprint = await digest(
    JSON.stringify([
      scope.churchId,
      type.id,
      type.version,
      source,
      times,
      timezone,
      venue,
      teamCalls,
      order,
      definitions,
      media,
    ]),
  );
  const manual = revisionIds(base.order).length - revisionIds(order).length;
  return {
    fingerprint,
    manual,
    date: 'date' in base ? base.date : undefined,
    details: 'details' in base ? base.details : undefined,
    timezone,
    venue,
    schedule: { times, order, positions, teamCalls, media },
  };
}

export async function prepareDraft(
  scope: Scope & { rights: PlannerRights },
  options: { type: ServiceType; plan: PlanEdit; basis: DraftBasis },
) {
  const { type, plan: edit, basis } = options;
  if (edit.version !== 0 || edit.serviceTypeId !== type.id) {
    return 'invalid' as const;
  }
  const base = await draftBasis(scope, type, basis.source);
  if (typeof base === 'string') {
    return base;
  }
  if (base.fingerprint !== basis.fingerprint) {
    return 'conflict' as const;
  }
  const times = chronological(edit.times);
  const order = reconcileOrder(base.schedule.order, times);
  if (!order) {
    return 'service_in_use' as const;
  }
  const calls = new Set(times.filter((slot) => slot.kind !== 'service').map((slot) => slot.id));
  const retain = (rules: CallRules) =>
    Object.fromEntries(Object.entries(rules).filter(([id]) => calls.has(id)));
  const positions = base.schedule.positions.map((row) => ({
    ...row,
    ...(row.calls && { calls: retain(row.calls) }),
  }));
  if (!positions.every((row) => validDuties(row, times))) {
    return 'position_in_use' as const;
  }
  const teamCalls = Object.fromEntries(
    Object.entries(base.schedule.teamCalls).map(([id, rules]) => [id, retain(rules)]),
  );
  return {
    ...base,
    timezone: edit.timezone,
    venue: edit.venue,
    schedule: { times, order, positions, teamCalls, media: base.schedule.media },
  };
}

function chooseSource(request: DraftRequest, plans: DraftOptions['plans']): DraftSource {
  const { source, day } = request;
  if (source) {
    if (source.kind === 'previous' && request.refresh) {
      const current = plans.find((row) => row.id === source.id);
      if (current) {
        return { ...source, version: current.version };
      }
    }
    return source;
  }
  const previous = plans.find((row) => !day || row.date < day);
  return previous
    ? { kind: 'previous', id: previous.id, version: previous.version }
    : { kind: 'blank' };
}

export async function readDraft(options: {
  db: Database;
  churchId: string;
  userId?: string;
  rights: PlannerRights;
  songs?: Scope['songs'];
  request: unknown;
}): Promise<DraftOptions | null> {
  const parsed = draftRequestSchema.safeParse(options.request);
  if (!options.rights.canCreate || !parsed.success) {
    return null;
  }
  const { churchId } = options;
  const { serviceTypeId, day } = parsed.data;
  const rights = await currentRights(options);
  if (!rights.canCreate || !permitsType(rights, serviceTypeId)) {
    return null;
  }
  return await options.db.transaction(async (db) => {
    const [type] = await db
      .select()
      .from(service)
      .where(and(eq(service.churchId, churchId), eq(service.id, serviceTypeId)))
      .for('share');
    if (!type) {
      return null;
    }
    const plans = await db
      .select({
        id: plan.id,
        title: plan.title,
        date: plan.date,
        version: plan.version,
      })
      .from(plan)
      .where(
        and(
          eq(plan.churchId, churchId),
          eq(plan.serviceTypeId, serviceTypeId),
          planFilter(rights),
          eq(plan.archived, false),
          eq(plan.cancelled, false),
        ),
      )
      .orderBy(desc(plan.date), plan.id);
    const templates = await db
      .select({ id: template.id, name: template.name })
      .from(template)
      .where(and(eq(template.churchId, churchId), eq(template.serviceTypeId, serviceTypeId)))
      .orderBy(template.name);
    const source = chooseSource(parsed.data, plans);
    const base = await draftBasis({ db, churchId, rights, songs: options.songs }, type, source);
    if (typeof base === 'string') {
      return { plans, templates, source, preview: base };
    }
    const { times, order, positions } = base.schedule;
    // Explicit duplication also supports archived and cancelled plans.
    if (source.kind === 'previous' && base.date && !plans.some((row) => row.id === source.id)) {
      plans.unshift({
        id: source.id,
        version: source.version,
        date: base.date,
        title: base.details?.title ?? '',
      });
    }
    const today = localDate(base.timezone);
    const next = base.date && dateAtOffset(base.date, 7);
    return {
      plans,
      templates,
      source,
      preview: {
        fingerprint: base.fingerprint,
        items: order.items.length,
        positions: options.rights.canViewTeam ? positions.length : undefined,
        manual: base.manual,
        plan: {
          id: crypto.randomUUID(),
          version: 0,
          serviceTypeId,
          date: day ?? (next && next > today ? next : today),
          timezone: base.timezone,
          venue: base.venue,
          times,
          title: '',
          theme: '',
          scripture: '',
          notes: '',
          ...base.details,
        },
      },
    };
  });
}

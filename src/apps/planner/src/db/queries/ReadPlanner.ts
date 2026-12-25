import { churchTable } from '@sundae/app-churches/db';
import type { Database, DbExecutor } from '@sundae/libs/db';
import { and, desc, eq, getTableColumns, sql } from 'drizzle-orm';
import type { Plan, PlannerSnapshot, PlannerView, ServiceOrder } from '../../contracts';
import { maxItems, withoutChartDetails } from '../../Order';
import type { PlannerRights } from '../../permissions';
import { planChanges, requiresSongsToPublish } from '../../Publication';
import { slotClock } from '../../Schedule';
import { plannerViewSchema } from '../../validations';
import {
  plannerPlanTable as plan,
  plannerPublicationTable as publication,
  plannerServiceTypeTable as serviceType,
  plannerTemplateTable as template,
} from '../index';
import { completionStatuses } from './Completion';
import { liveSlots } from './Live';
import { draftMedia, publishedMedia, recurringMedia } from './MediaAccess';
import type { Scope } from './Music';
import { adjacentPlans, dateFilter, firstService, pageSize, readPlanIndex } from './PlanIndex';
import { readTeam, scheduleStarts } from './ReadSchedule';
import { starts } from './Starts';
import { resolveLeaders, roster } from './Volunteers';

const { churchId: _church, media: _media, ...typeFields } = getTableColumns(serviceType);
const {
  churchId: _owner,
  teamCalls: _teamCalls,
  calendarVersion: _calendarVersion,
  calendarUpdatedAt: _calendarUpdatedAt,
  ...planFields
} = getTableColumns(plan);

function withoutLeaderLinks(order: ServiceOrder) {
  const items = order.items.map(({ positionId: _position, memberId: _member, ...item }) => item);
  return { ...order, items };
}

async function detail(
  db: DbExecutor,
  options: {
    churchId: string;
    id: string;
    published: boolean;
    userId?: string;
    rights: PlannerRights;
    coordinatorId?: string;
    songs?: Scope['songs'];
    types: PlannerSnapshot['types'];
  },
) {
  const { churchId, id, published, types, coordinatorId } = options;
  const [approved] = await db
    .select({ record: publication, starts: starts(publication) })
    .from(publication)
    .where(
      and(
        eq(publication.churchId, churchId),
        eq(publication.id, id),
        published ? eq(publication.archived, false) : undefined,
      ),
    );
  const metadata = approved && {
    author: approved.record.author,
    publishedAt: approved.record.publishedAt.toISOString(),
    serviceName: approved.record.serviceName,
    changes: approved.record.changes,
  };
  const liveTimes =
    approved && !approved.record.archived && !approved.record.cancelled
      ? await liveSlots({ db, churchId, backstage: options.rights.canViewBackstage }, approved)
      : undefined;
  if (published) {
    if (!approved) {
      return null;
    }
    const {
      churchId: _churchId,
      authorId: _id,
      leaders: _leaders,
      author: _author,
      publishedAt: _at,
      changes: _changes,
      serviceName: _name,
      media: _pins,
      ...fields
    } = approved.record;
    const completions =
      options.rights.canReport && !fields.cancelled
        ? await completionStatuses(
            { db, churchId, songs: options.songs },
            approved.record,
            approved.starts,
          )
        : undefined;
    return {
      active: {
        ...fields,
        order: withoutLeaderLinks(fields.order),
        starts: approved.starts,
      },
      pendingChanges: undefined,
      attachments: fields.cancelled
        ? []
        : await publishedMedia({ db, churchId, userId: options.userId }, approved.record),
      publication: metadata,
      liveTimes,
      completions,
    };
  }
  const [row] = await db
    .select({ ...planFields, recurring: serviceType.media, starts: scheduleStarts })
    .from(plan)
    .innerJoin(
      serviceType,
      and(eq(serviceType.churchId, plan.churchId), eq(serviceType.id, plan.serviceTypeId)),
    )
    .where(and(eq(plan.churchId, churchId), eq(plan.id, id)));
  const type = types.find((entry) => entry.id === row?.serviceTypeId);
  if (!row || !type) {
    return null;
  }
  const { media: local, recurring, ...active } = row;
  const media = [...recurring, ...local];
  const { order, choices, leaders } = await resolveLeaders({ db, churchId, coordinatorId }, active);
  return {
    active: {
      ...active,
      order:
        options.rights.canEditOrder || options.rights.canPublish
          ? order
          : withoutLeaderLinks(order),
    },
    ...(await draftMedia({ db, churchId, rights: options.rights }, { active, media, choices })),
    leaders: options.rights.canEditOrder ? choices : undefined,
    publication: metadata,
    liveTimes,
    requiresSongsToPublish:
      options.rights.canPublish && requiresSongsToPublish(order, approved?.record.order),
    pendingChanges: planChanges(
      { ...active, order, leaders, media, serviceName: type.name },
      approved?.record,
    ),
  };
}

// Build the filter from approved names, even when a service type has since been renamed.
export async function publishedTypes(db: DbExecutor, churchId: string) {
  return await db
    .selectDistinctOn([publication.serviceTypeId], {
      id: publication.serviceTypeId,
      name: publication.serviceName,
      venue: publication.venue,
      timezone: publication.timezone,
      version: publication.version,
      time: firstService(publication),
    })
    .from(publication)
    .where(and(eq(publication.churchId, churchId), eq(publication.archived, false)))
    .orderBy(publication.serviceTypeId, desc(publication.publishedAt), publication.id);
}

async function prepareMusic(
  scope: ReadScope,
  selection: {
    selected: NonNullable<Awaited<ReturnType<typeof detail>>>;
    accounts?: Awaited<ReturnType<typeof roster>>;
  },
): Promise<PlannerSnapshot['musicians']> {
  const { selected } = selection;
  const active: Plan = selected.active;
  if (!scope.songs || active.cancelled || active.archived) {
    active.order = { ...active.order, items: active.order.items.map(withoutChartDetails) };
    if (selected.pendingChanges && active.order.items.some((item) => item.revisionId)) {
      active.order.chartDetailsHidden = true;
    }
  }
  if (
    !scope.coordinatorId ||
    active.cancelled ||
    active.archived ||
    !(selected.pendingChanges
      ? scope.songs && scope.rights.canEditOrder
      : selected.completions?.length)
  ) {
    return undefined;
  }
  const accounts = selection.accounts ?? (await roster(scope));
  return [...accounts.values()]
    .filter((row) => row.name)
    .map(({ userId, name }) => ({ userId, name }));
}

type ReadScope = Scope & { rights: PlannerRights; userId?: string };

async function verifiedCoordinator(
  scope: ReadScope,
  view: PlannerView,
): Promise<string | undefined> {
  const { rights, coordinatorId } = scope;
  if (
    !rights.canViewTeam ||
    !coordinatorId ||
    (view.published && !(view.plan && rights.canReport))
  ) {
    return undefined;
  }
  const accounts = await roster(scope, [coordinatorId]);
  return accounts.get(coordinatorId)?.rights.canViewTeam ? coordinatorId : undefined;
}

async function typeAttachments(options: ReadScope) {
  const { db, churchId, rights } = options;
  if (rights.canManageMedia && rights.canManageTypes) {
    const recurring = await db
      .select({ id: serviceType.id, media: serviceType.media })
      .from(serviceType)
      .where(eq(serviceType.churchId, churchId));
    return { recurring: await recurringMedia({ db, churchId }, recurring) };
  }
  return {};
}

export async function readSnapshot(
  options: ReadScope & { view?: PlannerView | 'templates' },
): Promise<PlannerSnapshot | null> {
  const { db, churchId, rights } = options;
  const templates = options.view === 'templates';
  const parsed = plannerViewSchema.optional().safeParse(templates ? undefined : options.view);
  if (!parsed.success || !rights.canRead || (templates && !rights.canViewTemplates)) {
    return null;
  }
  const view = parsed.data;
  const [church] = await db
    .select({ timezone: churchTable.timezone })
    .from(churchTable)
    .where(eq(churchTable.id, churchId));
  if (!church) {
    return null;
  }
  const published = !rights.canViewDrafts || Boolean(view?.published);
  const types = published
    ? await publishedTypes(db, churchId)
    : await db
        .select(typeFields)
        .from(serviceType)
        .where(eq(serviceType.churchId, churchId))
        .orderBy(serviceType.name);
  const base = { ...church, types, plans: [], hasNext: false };
  if (templates) {
    const rows = await db
      .select({
        id: template.id,
        name: template.name,
        serviceTypeId: template.serviceTypeId,
        timezone: template.timezone,
        venue: template.venue,
        times: template.times,
        count: sql<number>`jsonb_array_length(${template.order}->'items')`,
      })
      .from(template)
      .where(eq(template.churchId, churchId))
      .orderBy(template.name);
    return {
      ...base,
      templates: rows.map(({ times, ...row }) => ({
        ...row,
        lastDayOffset: Math.max(
          0,
          ...times.filter((slot) => slot.kind === 'service').map((slot) => slot.dayOffset),
        ),
        services: times.filter((item) => item.kind === 'service').map((item) => slotClock(item)),
      })),
    };
  }
  if (!view) {
    return { ...base, ...(await typeAttachments(options)) };
  }
  const source = published ? publication : plan;
  const coordinatorId = await verifiedCoordinator(options, view);
  const scope = { db, churchId, source, coordinatorId };
  if (!view.plan) {
    const index = await readPlanIndex({
      ...scope,
      view,
      rights,
      timezone: church.timezone,
      names: new Map(types.map((type) => [type.id, type.name])),
    });
    return { ...base, ...index };
  }
  const selected = await detail(db, {
    churchId,
    id: view.plan,
    userId: options.userId,
    published,
    types,
    coordinatorId,
    songs: options.songs,
    rights,
  });
  if (!selected) {
    return null;
  }
  const adjacent = await adjacentPlans({ ...scope, active: selected.active });
  const staffing =
    coordinatorId && !published && !selected.active.archived
      ? await readTeam({ db, churchId, userId: coordinatorId, active: selected.active })
      : undefined;
  const { team, accounts } = staffing ?? {};
  const musicians = await prepareMusic({ ...options, coordinatorId }, { selected, accounts });
  const musicSuspended = Boolean(selected.active.archived && options.songs);
  return { ...base, ...selected, adjacent, musicians, team, musicSuspended };
}

/**
 * Reads the requested Planner view within the verified church.
 * @param options Verified church scope and request data.
 * @returns The visible records, or null for an unavailable target.
 */
export async function readPlanner(options: {
  db: Database;
  churchId: string;
  rights: PlannerRights;
  songs?: Scope['songs'];
  coordinatorId?: string;
  userId?: string;
  view?: PlannerView | 'templates';
}): Promise<PlannerSnapshot | null> {
  return await options.db.transaction(async (db) => await readSnapshot({ ...options, db }), {
    isolationLevel: 'repeatable read',
    accessMode: 'read only',
  });
}

/**
 * Lists upcoming destinations without disclosing draft notes or orders to Songs.
 * @param options Verified Planner and Songs access for this church.
 * @returns Up to twenty upcoming plans with room for a song, including their versions.
 */
export async function readSongDestinations(options: {
  db: Database;
  churchId: string;
  rights: PlannerRights;
}) {
  if (!options.rights.canEditOrder) {
    return [];
  }
  const time = firstService(plan);
  return await options.db
    .select({
      id: plan.id,
      version: plan.version,
      title: plan.title,
      date: plan.date,
      service: serviceType.name,
      time,
    })
    .from(plan)
    .innerJoin(
      serviceType,
      and(eq(serviceType.id, plan.serviceTypeId), eq(serviceType.churchId, plan.churchId)),
    )
    .where(
      and(
        eq(plan.churchId, options.churchId),
        dateFilter('upcoming', plan),
        eq(plan.cancelled, false),
        sql`jsonb_array_length(${plan.order}->'items') < ${maxItems}`,
      ),
    )
    .orderBy(plan.date, time, plan.id)
    .limit(pageSize);
}

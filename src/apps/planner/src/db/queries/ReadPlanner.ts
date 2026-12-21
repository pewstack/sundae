import { churchTable } from '@sundae/app-churches/db';
import type { Database, DbExecutor } from '@sundae/libs/db';
import { and, asc, desc, eq, getTableColumns, gte, lt, sql } from 'drizzle-orm';
import type { Plan, PlannerSnapshot, PlannerView } from '../../contracts';
import { withoutChartDetails } from '../../Order';
import { planChanges, requiresSongsToPublish } from '../../Publication';
import { localDate } from '../../Schedule';
import { plannerViewSchema } from '../../validations';
import {
  plannerPlanTable as plan,
  plannerPublicationTable as publication,
  plannerServiceTypeTable as serviceType,
  plannerTemplateTable as template,
} from '../index';
import { reportsFor } from './Completion';
import type { Scope } from './Music';
import { readTeam, readWithdrawals } from './ReadSchedule';
import { starts } from './Starts';
import { resolveLeaders, roster } from './Volunteers';

const pageSize = 20;
const { churchId: _church, ...typeFields } = getTableColumns(serviceType);
const { churchId: _owner, ...planFields } = getTableColumns(plan);

type Source = typeof plan | typeof publication;

async function detail(
  db: DbExecutor,
  options: {
    churchId: string;
    id: string;
    published: boolean;
    canPublish: boolean;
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
      ...fields
    } = approved.record;
    const items = fields.order.items.map(
      ({ positionId: _position, memberId: _member, ...item }) => item,
    );
    const completions =
      options.canPublish && !fields.cancelled
        ? await reportsFor({ db, churchId, songs: options.songs }, approved.record, approved.starts)
        : undefined;
    return {
      active: {
        ...fields,
        order: { ...fields.order, items },
        starts: approved.starts,
      },
      publication: metadata,
      completions,
    };
  }
  const [active] = await db
    .select({ ...planFields, starts: starts(plan) })
    .from(plan)
    .where(and(eq(plan.churchId, churchId), eq(plan.id, id)));
  const type = types.find((row) => row.id === active?.serviceTypeId);
  if (!active || !type) {
    return null;
  }
  const { order, choices, leaders } = await resolveLeaders({ db, churchId, coordinatorId }, active);
  return {
    active: { ...active, order },
    leaders: choices,
    publication: metadata,
    requiresSongsToPublish:
      options.canPublish && requiresSongsToPublish(order, approved?.record.order),
    pendingChanges: planChanges(
      { ...active, order, leaders, serviceName: type.name },
      approved?.record,
    ),
  };
}

function dateFilter(tab: PlannerView['tab'], source: Source) {
  const today = sql`(CURRENT_TIMESTAMP AT TIME ZONE ${source.timezone})::date`;
  if (tab === 'archived') {
    return eq(source.archived, true);
  }
  return and(
    eq(source.archived, false),
    tab === 'past' ? lt(source.date, today) : gte(source.date, today),
  );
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
      time: sql<string>`jsonb_path_query_first(${publication.times}, '$[*] ? (@.kind == "service").time') #>> '{}'`,
    })
    .from(publication)
    .where(and(eq(publication.churchId, churchId), eq(publication.archived, false)))
    .orderBy(publication.serviceTypeId, desc(publication.publishedAt));
}

async function listPlans(options: {
  db: DbExecutor;
  churchId: string;
  view: PlannerView;
  source: Source;
}) {
  const { db, churchId, view, source } = options;
  const scope = eq(source.churchId, churchId);
  const order = view.tab === 'upcoming' ? asc : desc;
  // Schedules are chronological, including when a rehearsal precedes the service.
  const firstService = sql`jsonb_path_query_first(${source.times}, '$[*] ? (@.kind == "service").time')`;
  return await db
    .select({
      id: source.id,
      ...(source === publication ? { serviceName: publication.serviceName } : {}),
      date: source.date,
      serviceTypeId: source.serviceTypeId,
      title: source.title,
      theme: source.theme,
      cancelled: source.cancelled,
      times: source.times,
    })
    .from(source)
    .where(
      and(
        scope,
        dateFilter(view.tab, source),
        source === publication ? eq(source.archived, false) : undefined,
        view.serviceTypeId ? eq(source.serviceTypeId, view.serviceTypeId) : undefined,
      ),
    )
    .orderBy(order(source.date), order(firstService), order(source.id))
    .limit(pageSize + 1)
    .offset(view.page * pageSize);
}

async function teamForDraft(scope: {
  db: DbExecutor;
  churchId: string;
  userId: string;
  active: PlannerSnapshot['active'];
  published: boolean;
}): Promise<PlannerSnapshot['team']> {
  const { active, published } = scope;
  if (!active || published || active.archived) {
    return undefined;
  }
  const target = {
    db: scope.db,
    churchId: scope.churchId,
    userId: scope.userId,
    planId: active.id,
  };
  return active.cancelled || active.date < localDate(active.timezone)
    ? await readWithdrawals(target)
    : await readTeam(target);
}

async function prepareMusic(
  scope: Scope & { canEdit: boolean },
  selection: {
    selected: Awaited<ReturnType<typeof detail>> | undefined;
    team?: PlannerSnapshot['team'];
  },
): Promise<PlannerSnapshot['musicians']> {
  const { selected, team } = selection;
  if (!selected) {
    return undefined;
  }
  const active: Plan = selected.active;
  if (!scope.songs || active.cancelled || active.archived) {
    active.order = { ...active.order, items: active.order.items.map(withoutChartDetails) };
    if (selected.pendingChanges && active.order.items.some((item) => item.revisionId)) {
      active.order.chartDetailsHidden = true;
    }
  }
  if (
    !scope.coordinatorId ||
    !scope.canEdit ||
    active.cancelled ||
    active.archived ||
    !(selected.pendingChanges ? scope.songs : selected.completions?.length)
  ) {
    return undefined;
  }
  if (team && !team.withdrawOnly) {
    return team.volunteers.filter((row) => row.name);
  }
  const accounts = await roster(scope);
  return [...accounts.values()]
    .filter((row) => row.name)
    .map(({ userId, name }) => ({ userId, name }));
}

export async function readSnapshot(options: {
  db: DbExecutor;
  churchId: string;
  canEdit: boolean;
  songs?: Scope['songs'];
  publisher?: { id: string };
  coordinatorId?: string;
  view?: PlannerView | 'templates';
}): Promise<PlannerSnapshot | null> {
  const { db, churchId, canEdit } = options;
  const templates = options.view === 'templates';
  const parsed = plannerViewSchema.optional().safeParse(templates ? undefined : options.view);
  if (!parsed.success || (!canEdit && templates)) {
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
  const published = !canEdit || Boolean(view?.published);
  const types =
    published && view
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
        services: times.filter((item) => item.kind === 'service').map((item) => item.time),
      })),
    };
  }
  if (!view) {
    return base;
  }
  const source = published ? publication : plan;
  const rows = await listPlans({ db, churchId, view, source });
  const id = view.plan ?? rows.at(0)?.id;
  const selected = id
    ? await detail(db, {
        churchId,
        id,
        published,
        types,
        coordinatorId: options.coordinatorId,
        songs: options.songs,
        canPublish: Boolean(canEdit && options.publisher),
      })
    : undefined;
  if (selected === null) {
    return null;
  }
  const team =
    selected && options.coordinatorId
      ? await teamForDraft({
          db,
          churchId,
          userId: options.coordinatorId,
          active: selected.active,
          published,
        })
      : undefined;
  const musicians = await prepareMusic(options, { selected, team });
  return {
    ...base,
    ...selected,
    musicians,
    team,
    plans: rows.slice(0, pageSize).map(({ times, ...row }) => ({
      ...row,
      services: times.filter((item) => item.kind === 'service').map((item) => item.time),
    })),
    hasNext: rows.length > pageSize,
  };
}

/**
 * Reads one list page and the requested detail within the verified church.
 * @param options Verified church scope and request data.
 * @returns The visible records, or null for an unavailable target.
 */
export async function readPlanner(options: {
  db: Database;
  churchId: string;
  canEdit: boolean;
  songs?: Scope['songs'];
  publisher?: { id: string };
  coordinatorId?: string;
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
 * @returns The next twenty editable services and their versions.
 */
export async function readSongDestinations(options: {
  db: Database;
  churchId: string;
  canEdit: boolean;
}) {
  if (!options.canEdit) {
    return [];
  }
  const time = sql<string>`jsonb_path_query_first(${plan.times}, '$[*] ? (@.kind == "service").time') #>> '{}'`;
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
      ),
    )
    .orderBy(plan.date, time, plan.id)
    .limit(pageSize);
}

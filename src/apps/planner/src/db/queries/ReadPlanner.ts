import {
  churchTable,
  churchTeamMemberTable as membership,
  churchTeamTable as churchTeam,
} from '@sundae/app-churches/db';
import type { Database, DbExecutor } from '@sundae/libs/db';
import { and, desc, eq, getTableColumns, sql } from 'drizzle-orm';
import type { Plan, PlannerSnapshot, PlannerView, ServiceOrder } from '../../contracts';
import { maxItems, withoutChartDetails } from '../../Order';
import type { PlannerRights } from '../../permissions';
import { slotClock } from '../../Schedule';
import { plannerViewSchema } from '../../validations';
import {
  plannerSettingsTable as settings,
  plannerPlanTable as plan,
  plannerServiceTypeTable as serviceType,
  plannerTemplateTable as template,
} from '../index';
import { currentRights, planFilter, readSettings, typeFilter } from './Access';
import { completionStatuses } from './Completion';
import { liveSlots } from './Live';
import { managerMedia, memberMedia, recurringMedia } from './MediaAccess';
import type { Scope } from './Music';
import { visibleNotes } from './Notes';
import { adjacentPlans, dateFilter, firstService, pageSize, readPlanIndex } from './PlanIndex';
import { readTeam } from './ReadSchedule';
import { scheduleStarts, serviceStarts } from './Slots';
import { resolveLeaders, roster } from './Volunteers';

const { churchId: _church, media: _media, ...typeFields } = getTableColumns(serviceType);
const {
  churchId: _owner,
  teamCalls: _teamCalls,
  cancellationVersion: _cancellationVersion,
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
    userId?: string;
    rights: PlannerRights;
    coordinatorId?: string;
    songs?: Scope['songs'];
    config: typeof settings.$inferSelect | null;
  },
) {
  const { churchId, id, coordinatorId, rights, userId } = options;
  const [row] = await db
    .select({
      ...planFields,
      recurring: serviceType.media,
      starts: scheduleStarts,
      clocks: serviceStarts,
    })
    .from(plan)
    .innerJoin(
      serviceType,
      and(eq(serviceType.churchId, plan.churchId), eq(serviceType.id, plan.serviceTypeId)),
    )
    .where(
      and(
        eq(plan.churchId, churchId),
        eq(plan.id, id),
        planFilter(rights),
        rights.canViewArchives ? undefined : eq(plan.archived, false),
      ),
    );
  if (!row) {
    return null;
  }
  const { media: local, recurring, extraNotes, clocks, ...active } = row;
  const media = [...recurring, ...local];
  const { order, choices } = await resolveLeaders({ db, churchId, coordinatorId }, active);
  const available = !active.archived && !active.cancelled;
  const liveTimes = available
    ? await liveSlots(
        { db, churchId, rights, backstage: rights.canViewBackstage },
        { record: active, starts: clocks },
      )
    : undefined;
  const completions =
    available && rights.canReport
      ? await completionStatuses({ db, churchId, songs: options.songs }, active, clocks)
      : undefined;
  const files = rights.canManageMedia
    ? await managerMedia({ db, churchId, rights }, { active, media, choices })
    : {
        attachments: available
          ? await memberMedia({ db, churchId, userId }, { ...active, media })
          : [],
      };
  return {
    ...(await visibleNotes({ ...options, db }, { ...active, extraNotes })),
    active: { ...active, order: rights.canEditOrder ? order : withoutLeaderLinks(order) },
    ...files,
    leaders: rights.canEditOrder ? choices : undefined,
    liveTimes,
    completions,
  };
}

// Readers only need filter choices and defaults from plans they can open.
export async function visibleTypes(db: DbExecutor, churchId: string, rights: PlannerRights) {
  if (
    rights.canViewTemplates ||
    rights.canManageTypes ||
    rights.canEditDetails ||
    rights.canViewArchives ||
    rights.canViewTeam
  ) {
    return await db
      .select(typeFields)
      .from(serviceType)
      .where(and(eq(serviceType.churchId, churchId), typeFilter(serviceType.id, rights)))
      .orderBy(serviceType.name);
  }
  return await db
    .selectDistinctOn([plan.serviceTypeId], {
      id: plan.serviceTypeId,
      name: serviceType.name,
      venue: plan.venue,
      timezone: plan.timezone,
      version: serviceType.version,
      time: firstService,
    })
    .from(plan)
    .innerJoin(
      serviceType,
      and(eq(serviceType.churchId, plan.churchId), eq(serviceType.id, plan.serviceTypeId)),
    )
    .where(and(eq(plan.churchId, churchId), eq(plan.archived, false), planFilter(rights)))
    .orderBy(plan.serviceTypeId, desc(plan.date), plan.id);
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
    if (scope.rights.canEditOrder && active.order.items.some((item) => item.revisionId)) {
      active.order.chartDetailsHidden = true;
    }
  }
  if (
    !scope.coordinatorId ||
    active.cancelled ||
    active.archived ||
    (!(scope.songs && scope.rights.canEditOrder) && !selected.completions?.length)
  ) {
    return undefined;
  }
  const accounts = selection.accounts ?? (await roster(scope));
  return [...accounts.values()]
    .filter((row) => row.name)
    .map(({ userId, name }) => ({ userId, name }));
}

type ReadScope = Scope & { rights: PlannerRights; userId?: string };

async function verifiedCoordinator(scope: ReadScope): Promise<string | undefined> {
  const { rights, coordinatorId } = scope;
  if (!rights.canViewTeam || !coordinatorId) {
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
      .where(and(eq(serviceType.churchId, churchId), typeFilter(serviceType.id, rights)));
    return { recurring: await recurringMedia({ db, churchId }, recurring) };
  }
  return {};
}

async function planDetail(options: Parameters<typeof detail>[1] & { db: DbExecutor }) {
  const { db, churchId, rights, coordinatorId } = options;
  const selected = await detail(db, options);
  if (!selected) {
    return null;
  }
  const adjacent = await adjacentPlans({
    db,
    churchId,
    rights,
    active: selected.active,
  });
  const staffing =
    coordinatorId && !selected.active.archived
      ? await readTeam({ db, churchId, userId: coordinatorId, active: selected.active })
      : undefined;
  const { team, accounts } = staffing ?? {};
  const musicians = await prepareMusic(options, { selected, accounts });
  const musicSuspended = Boolean(selected.active.archived && options.songs);
  return { ...selected, adjacent, musicians, team, musicSuspended };
}

export async function readSnapshot(
  options: ReadScope & { view?: PlannerView | 'templates' },
): Promise<PlannerSnapshot | null> {
  const { db, churchId } = options;
  const templates = options.view === 'templates';
  const parsed = plannerViewSchema.optional().safeParse(templates ? undefined : options.view);
  if (!parsed.success || !options.rights.canRead) {
    return null;
  }
  const view = parsed.data;
  const [record] = await db
    .select({ timezone: churchTable.timezone, config: settings })
    .from(churchTable)
    .leftJoin(settings, eq(settings.churchId, churchTable.id))
    .where(eq(churchTable.id, churchId));
  if (!record) {
    return null;
  }
  const { config, ...church } = record;
  const rights = await currentRights(options, config?.restrictions ?? []);
  if (templates && !rights.canViewTemplates) {
    return null;
  }
  const types = await visibleTypes(db, churchId, rights);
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
      .where(and(eq(template.churchId, churchId), typeFilter(template.serviceTypeId, rights)))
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
    return {
      ...base,
      ...(await typeAttachments({ ...options, rights })),
      ...(rights.canManageTypes && { settings: await readSettings(options) }),
    };
  }
  const coordinatorId = await verifiedCoordinator({ ...options, rights });
  const scope = { db, churchId, coordinatorId, rights };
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
  const result = await planDetail({
    db,
    config,
    churchId,
    id: view.plan,
    userId: options.userId,
    coordinatorId,
    songs: options.songs,
    rights,
  });
  return result && { ...base, ...result };
}

// Compare only visible records. A recurring file, a changed team or a new plan
// can affect a viewer without advancing the version of their open plan.
export async function readPlannerRevision(scope: ReadScope & { userId: string; planId?: string }) {
  const { churchId, db, rights, planId, userId } = scope;
  if (!rights.canRead) {
    return null;
  }
  const [stamp] = await db
    .select({
      plans: sql<string>`md5(coalesce(string_agg(
        concat_ws(':', ${plan.id}, ${plan.version}, ${serviceType.version}), ',' ORDER BY ${plan.id}
      ), ''))`,
      teams: sql<string | null>`(
        SELECT md5(string_agg(concat_ws(':', ${churchTeam.id}, ${churchTeam.version}, ${membership.active}, ${membership.leader}),
          ',' ORDER BY ${churchTeam.id}))
        FROM ${churchTeam}
        INNER JOIN ${membership}
          ON ${membership.churchId} = ${churchTeam.churchId} AND ${membership.teamId} = ${churchTeam.id}
        WHERE ${churchTeam.churchId} = ${churchId} AND ${membership.userId} = ${userId}
      )`,
    })
    .from(plan)
    .innerJoin(
      serviceType,
      and(eq(serviceType.churchId, plan.churchId), eq(serviceType.id, plan.serviceTypeId)),
    )
    .where(
      and(
        eq(plan.churchId, churchId),
        planId ? eq(plan.id, planId) : undefined,
        rights.canViewArchives ? undefined : eq(plan.archived, false),
        planFilter(rights),
      ),
    );
  return JSON.stringify([stamp, rights, scope.songs]);
}

/**
 * Reads the requested Planner view within the verified church.
 * @param options - Verified church scope and request data.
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
 * Lists upcoming destinations without disclosing plan notes or orders to Songs.
 * @param options - Verified Planner and Songs access for this church.
 * @returns Up to twenty upcoming plans with room for a song, including their versions.
 */
export async function readSongDestinations(options: {
  db: Database;
  churchId: string;
  userId?: string;
  rights: PlannerRights;
}) {
  const rights = await currentRights(options);
  if (!rights.canEditOrder) {
    return [];
  }
  const time = firstService;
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
        planFilter(rights),
        dateFilter('upcoming'),
        eq(plan.cancelled, false),
        sql`jsonb_array_length(${plan.order}->'items') < ${maxItems}`,
      ),
    )
    .orderBy(plan.date, time, plan.id)
    .limit(pageSize);
}

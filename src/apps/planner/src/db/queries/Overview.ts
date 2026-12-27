import type { Database } from '@sundae/libs/db';
import { and, between, eq, inArray, or, sql } from 'drizzle-orm';
import type {
  CopyChoice,
  Overview,
  LineupTeam,
  OverviewPlan,
  OverviewRole,
  OverviewSummary,
  OverviewView,
  Period,
  PlanTime,
  RotationRole,
  Workload,
} from '../../contracts';
import type { SummaryItem } from '../../MultiWeek';
import {
  filteredPlans,
  movePeriod,
  overviewMusic,
  overviewPageSize,
  periodLength,
  roleCoverage,
  rotationScope,
  serviceSummary,
} from '../../MultiWeek';
import { orderedItems } from '../../Order';
import {
  delegatedLeader,
  permitsType,
  staffingOnly,
  canAssignPosition,
  canSendForPosition,
} from '../../permissions';
import type { PlannerRights } from '../../permissions';
import { dateAtOffset, maxDayOffset, slotClock } from '../../Schedule';
import { copyItemsSchema, overviewSchema } from '../../validations';
import { appliesToService, teamLink } from '../../Volunteers';
import {
  plannerPlanTable as plan,
  plannerPublicationTable as publication,
  plannerPositionTable as position,
} from '../index';
import { currentRights, planFilter } from './Access';
import { churchCalendar } from './ChurchCalendar';
import { ministries, staffingAccess } from './Ministries';
import type { Scope } from './Music';
import type { Account, Audience } from './Notices';
import { lineupTeam, savedPresets } from './Presets';
import { publishedTypes, readSnapshot } from './ReadPlanner';
import { scheduleSlots } from './Slots';
import type { PositionRow, ChurchScope } from './Volunteers';
import { assignee, roster, staffingRole } from './Volunteers';

type Source = typeof plan | typeof publication;
type Clock = Pick<PlanTime, 'id' | 'time' | 'dayOffset'>;

function serviceTimes(source: Source) {
  return sql<Clock[]>`(
    SELECT coalesce(jsonb_agg(jsonb_build_object(
      'id', slot->'id', 'time', slot->'time', 'dayOffset', slot->'dayOffset'
    ) ORDER BY n), '[]'::jsonb)
    FROM jsonb_array_elements(${source.times}) WITH ORDINALITY AS slots(slot, n)
    WHERE slot->>'kind' = 'service'
  )`;
}

// Keep notes, cues, leader identities and chart resources out of both reads.
function projectedItems(source: Source, mode: 'matrix' | 'copy') {
  return sql<SummaryItem[]>`(
    SELECT coalesce(jsonb_agg(jsonb_build_object(
      'id', item->'id', 'title', item->'title', 'section', item->'section',
      'kind', item->'kind', 'key', item->'key', 'serviceIds', item->'serviceIds',
      'placement', item->'placement'
      ${mode === 'matrix' ? sql`, 'pinned', item->>'revisionId' IS NOT NULL` : sql``}
    ) ORDER BY n), '[]'::jsonb)
    FROM jsonb_array_elements(${source.order}->'items') WITH ORDINALITY AS entries(item, n)
    ${mode === 'matrix' ? sql`WHERE item->>'kind' IN ('reading', 'song', 'placeholder')` : sql``}
  )`;
}

// A service can fall inside the workload period even when its plan is outside the matrix.
function overlappingServices(source: Source, period: Period) {
  return and(
    eq(source.cancelled, false),
    sql`${source.date} BETWEEN ${period.from}::date - ${maxDayOffset}::int AND ${period.to}::date + ${maxDayOffset}::int`,
    sql`EXISTS (
      SELECT FROM jsonb_array_elements(${source.times}) slot
      WHERE slot->>'kind' = 'service'
        AND ${source.date} + coalesce((slot->>'dayOffset')::int, 0) BETWEEN ${period.from}::date AND ${period.to}::date
    )`,
  );
}

function inPeriod(
  source: Source,
  options: { churchId: string; period: Period; rights: PlannerRights; workload?: Period },
) {
  const { churchId, period, workload } = options;
  return and(
    eq(source.churchId, churchId),
    planFilter(source, options.rights),
    eq(source.archived, false),
    or(
      between(source.date, period.from, period.to),
      workload && overlappingServices(source, workload),
    ),
    period.serviceTypeId ? eq(source.serviceTypeId, period.serviceTypeId) : undefined,
  );
}

async function overviewRows(
  options: ChurchScope & {
    period: Period;
    range: Period;
    coordinatorId?: string;
    rights: PlannerRights;
    instant: string;
  },
) {
  const { db, range, period, coordinatorId, rights } = options;
  const { canViewDrafts } = rights;
  const source = canViewDrafts ? plan : publication;
  const workload = coordinatorId ? period : undefined;
  return await db
    .select({
      id: source.id,
      date: source.date,
      title: source.title,
      series: source.series,
      season: source.season,
      serviceTypeId: source.serviceTypeId,
      times: serviceTimes(source),
      cancelled: source.cancelled,
      version: source.version,
      upcoming: canViewDrafts
        ? sql<string[]>`ARRAY(SELECT service_id FROM (${scheduleSlots}) duties
            WHERE service_id IS NOT NULL AND starts_at > ${options.instant}::timestamptz)`
        : sql<string[]>`ARRAY[]::text[]`,
      ...(canViewDrafts ? {} : { service: publication.serviceName }),
    })
    .from(source)
    .where(inPeriod(source, { ...options, period: range, workload }))
    .orderBy(source.date, source.id);
}

type Records = Awaited<ReturnType<typeof overviewRows>>;

// Checking the array length can decompress a large order. Stop at the first
// nonempty draft until the editor actually opens the source picker.
export async function readCopySources(
  options: ChurchScope & {
    userId?: string;
    rights: PlannerRights;
    period: Period;
    firstOnly?: boolean;
    ids?: string[];
  },
) {
  if (!options.rights.canEditOrder) {
    return [];
  }
  const query = options.db
    .select({ id: plan.id })
    .from(plan)
    .where(
      and(
        inPeriod(plan, { ...options, rights: await currentRights(options) }),
        options.ids && inArray(plan.id, options.ids),
        sql`jsonb_array_length(${plan.order}->'items') > 0`,
      ),
    );
  const rows = options.firstOnly ? await query.limit(1) : await query;
  return rows.map((row) => row.id);
}

export async function readCopyChoices(
  options: ChurchScope & {
    userId?: string;
    rights: PlannerRights;
    period: Period;
    source: unknown;
  },
): Promise<CopyChoice[] | null> {
  const target = copyItemsSchema.shape.source.safeParse(options.source);
  if (!options.rights.canEditOrder || !target.success) {
    return null;
  }
  const [record] = await options.db
    .select({ items: projectedItems(plan, 'copy'), times: serviceTimes(plan) })
    .from(plan)
    .where(
      and(
        inPeriod(plan, { ...options, rights: await currentRights(options) }),
        eq(plan.id, target.data.id),
        eq(plan.version, target.data.version),
      ),
    );
  if (!record) {
    return null;
  }
  const clocks = new Map(record.times.map((slot) => [slot.id, slotClock(slot)]));
  return orderedItems(record.items).map(
    ({ id, title, section, kind, key, placement, serviceIds }) => ({
      times: serviceIds?.map((serviceId) => clocks.get(serviceId) ?? ''),
      id,
      title,
      kind,
      section,
      key,
      ...(placement && { placement }),
    }),
  );
}

async function overviewColumns(
  options: ChurchScope & {
    view: OverviewView;
    plans: OverviewSummary[];
    canViewDrafts: boolean;
    rights: PlannerRights;
    music: boolean;
    byPlan?: Map<string, OverviewRole[]>;
  },
): Promise<OverviewPlan[]> {
  const { db, churchId, view, plans, canViewDrafts, music, byPlan } = options;
  const source = canViewDrafts ? plan : publication;
  const filtered = filteredPlans(plans, view);
  const index = Math.max(
    0,
    filtered.findIndex((row) => row.id === view.column),
  );
  const start = index - (index % overviewPageSize);
  const visible = new Map(
    filtered.slice(start, start + overviewPageSize).map((row) => [row.id, row]),
  );
  const rows = await db
    .select({
      id: source.id,
      theme: source.theme,
      speaker: source.speaker,
      worshipLeader: source.worshipLeader,
      timezone: source.timezone,
      scripture: source.scripture,
      items:
        canViewDrafts && staffingOnly(options.rights)
          ? sql<SummaryItem[]>`'[]'::jsonb`
          : projectedItems(source, 'matrix'),
    })
    .from(source)
    .where(
      and(
        eq(source.churchId, churchId),
        eq(source.archived, false),
        inArray(source.id, [...visible.keys()]),
      ),
    )
    .orderBy(source.date, source.id);

  return rows.map(({ items, ...row }) => {
    const summary = visible.get(row.id);
    if (!summary) {
      throw new Error('Missing overview summary');
    }
    const { services, draft: _draft, ...header } = summary;
    const positions = !summary.cancelled && byPlan ? (byPlan.get(row.id) ?? []) : undefined;
    const ordered = orderedItems(items);
    return {
      ...header,
      ...row,
      music: overviewMusic(ordered),
      services: services.map(({ serviceId, time, dayOffset }) => ({
        ...(dayOffset && { dayOffset }),
        ...serviceSummary({
          items: ordered,
          slot: { id: serviceId, time },
          positions,
          music,
        }),
      })),
    };
  });
}

function collectRole(options: {
  teams: Awaited<ReturnType<typeof ministries>>;
  userId: string;
  rights: PlannerRights;
  record: Records[number];
  row: OverviewRole;
  roles: Map<string, { role: RotationRole; index: number }>;
  roleIndexes: Map<string, Set<number>>;
}) {
  const { teams, userId, rights, record, row, roles, roleIndexes } = options;
  if (!record.upcoming.some((id) => appliesToService(row, id))) {
    return false;
  }
  const access = staffingAccess({
    teams,
    userId,
    target: row,
    serviceTypeId: record.serviceTypeId,
  });
  if (access.unlinked || !canAssignPosition(rights, access.led)) {
    return false;
  }
  const team = row.teamId ? teams.get(row.teamId) : undefined;
  const role = {
    ...teamLink(row),
    serviceTypeId: record.serviceTypeId,
    name: team?.positions.find((pos) => pos.id === row.teamPositionId)?.name ?? row.name,
    group: team?.name ?? row.group,
    ...rotationScope(row, record.times),
  };
  const key = JSON.stringify(role);
  const entry = roles.get(key) ?? { role, index: roles.size };
  roles.set(key, entry);
  const indexes = roleIndexes.get(record.id) ?? new Set<number>();
  roleIndexes.set(record.id, indexes.add(entry.index));
  return true;
}

function restrictPeople(
  people: Map<string, Workload>,
  teams: Awaited<ReturnType<typeof ministries>>,
  coordinatorId: string,
) {
  const visible = new Set(
    [...teams.values()]
      .filter((team) =>
        team.members.some(
          (person) => person.active && person.leader && person.userId === coordinatorId,
        ),
      )
      .flatMap((team) =>
        team.members.filter((person) => person.active).map((person) => person.userId),
      ),
  );
  for (const id of people.keys()) {
    if (!visible.has(id)) {
      people.delete(id);
    }
  }
}

function recordWorkload(options: {
  person?: Workload;
  row: Pick<PositionRow, 'status' | 'serviceId' | 'serviceIds'>;
  record: Records[number];
  period: Period;
}) {
  const { person, row, record, period } = options;
  if (!person || !row.status || row.status === 'declined') {
    return;
  }
  const inRange = (date: string) => date >= period.from && date <= period.to;
  // Call-only assignments count on the plan date without adding a service day.
  let assigned = row.serviceIds?.length === 0 && inRange(record.date);
  for (const service of record.times) {
    const date = dateAtOffset(record.date, service.dayOffset);
    if (inRange(date) && appliesToService(row, service.id)) {
      assigned = true;
      if (!person.dates.includes(date)) {
        person.dates.push(date);
      }
    }
  }
  if (assigned) {
    person[row.status] += 1;
  }
}

function rotationOptions(
  options: Pick<Audience, 'teams' | 'accounts'> & { actor: Account; roles: RotationRole[] },
) {
  const { actor, accounts, teams, roles } = options;
  const lineupTeams: LineupTeam[] = [];
  const customTypes = new Set<string>();
  for (const { teamId, serviceTypeId } of roles) {
    if (!teamId) {
      customTypes.add(serviceTypeId);
    } else if (
      !lineupTeams.some((entry) => entry.teamId === teamId && entry.serviceTypeId === serviceTypeId)
    ) {
      const team = lineupTeam({ actor, accounts, teams, teamId, serviceTypeId });
      if (team) {
        lineupTeams.push(team);
      }
    }
  }
  // Custom roles need no qualification. Send only exceptions to the workload roster.
  const customExclusions: Record<string, string[]> = {};
  for (const id of customTypes) {
    for (const person of accounts.values()) {
      if (!permitsType(person.rights, id)) {
        (customExclusions[id] ??= []).push(person.userId);
      }
    }
  }
  return { lineupTeams, ...(Object.keys(customExclusions).length && { customExclusions }) };
}

async function teamStats(
  options: ChurchScope & {
    coordinatorId: string;
    period: Period;
    records: Records;
    matrixIds: Set<string>;
  },
) {
  const { db, churchId, coordinatorId, records, period, matrixIds } = options;
  const accounts = await roster(options);
  const actor = accounts.get(coordinatorId);
  if (!actor?.rights.canViewTeam) {
    return null;
  }
  const { rights } = actor;
  const people = new Map<string, Workload>();
  for (const { userId, name } of accounts.values()) {
    people.set(userId, { userId, name, dates: [], assigned: 0, pending: 0, accepted: 0 });
  }
  const plans = new Map(records.filter((row) => !row.cancelled).map((row) => [row.id, row]));
  const positions = await db
    .select({
      planId: position.planId,
      id: position.id,
      name: position.name,
      group: position.group,
      teamId: position.teamId,
      teamPositionId: position.teamPositionId,
      seat: position.seat,
      serviceId: position.serviceId,
      serviceIds: position.serviceIds,
      status: position.status,
      userId: position.userId,
      membership: position.membership,
      requestId: position.requestId,
    })
    .from(position)
    .where(and(eq(position.churchId, churchId), inArray(position.planId, [...plans.keys()])))
    .orderBy(position.name, position.id);
  const ids = [...new Set(positions.flatMap((row) => (row.teamId ? [row.teamId] : [])))];
  const teams = await ministries({ db, churchId, accounts, ids });
  if (delegatedLeader(rights)) {
    restrictPeople(people, teams, coordinatorId);
  }
  const matrixTeams = new Set(
    positions.filter((row) => matrixIds.has(row.planId)).map((row) => row.teamId),
  );
  const messageTeams = [...teams.values()]
    .filter((team) => matrixTeams.has(team.id))
    .filter((team) =>
      canSendForPosition(
        rights,
        team.members.some(
          (person) => person.userId === coordinatorId && person.active && person.leader,
        ),
      ),
    )
    .map(({ id, name }) => ({ id, name }));
  const roles = new Map<string, { role: RotationRole; index: number }>();
  const roleIndexes = new Map<string, Set<number>>();
  const byPlan = new Map<string, OverviewRole[]>();
  for (const row of positions) {
    const record = plans.get(row.planId);
    if (!record) {
      continue;
    }
    if (
      delegatedLeader(rights) &&
      !staffingAccess({
        teams,
        userId: coordinatorId,
        serviceTypeId: record.serviceTypeId,
        target: row,
      }).led
    ) {
      continue;
    }
    const member = assignee(row, accounts);
    recordWorkload({ person: member && people.get(member.userId), row, record, period });
    if (!matrixIds.has(record.id)) {
      continue;
    }
    const slot = staffingRole(row, member);
    const slots = byPlan.get(record.id) ?? [];
    const cell: OverviewRole = {
      ...slot,
      ...(row.status && member?.name && { volunteerName: member.name }),
    };
    slots.push(cell);
    byPlan.set(record.id, slots);
    if (record.date < period.from) {
      continue;
    }
    const editable = collectRole({
      teams,
      userId: coordinatorId,
      rights,
      record,
      row: slot,
      roles,
      roleIndexes,
    });
    if (editable && !row.requestId && (cell.status === 'open' || cell.status === 'assigned')) {
      cell.editable = true;
    }
  }
  const choices = [...roles.values()].map((entry) => entry.role);
  return {
    byPlan,
    roleIndexes,
    team: {
      messageTeams,
      ...rotationOptions({ actor, accounts, teams, roles: choices }),
      roles: choices,
      people: [...people.values()].map((person) => ({ ...person, dates: person.dates.toSorted() })),
    },
  };
}

export async function readOverview(options: {
  db: Database;
  churchId: string;
  userId?: string;
  rights: PlannerRights;
  coordinatorId?: string;
  songs?: Scope['songs'];
  view: unknown;
  now?: Date;
}): Promise<Overview | null> {
  const parsed = overviewSchema.safeParse(options.view);
  if (!parsed.success || !options.rights.canRead) {
    return null;
  }
  const { churchId } = options;
  const { serviceTypeId, compare = false } = parsed.data;
  return await options.db.transaction(
    async (db) => {
      const calendar = await churchCalendar({ db, churchId, now: options.now });
      if (!calendar) {
        return null;
      }
      const rights = await currentRights({ ...options, db }, calendar.restrictions);
      const { canViewDrafts } = rights;
      const coordinatorId = rights.canViewTeam ? options.coordinatorId : undefined;
      const scope = { db, churchId, rights };
      const from = parsed.data.from ?? calendar.today;
      const period = { from, to: parsed.data.to ?? dateAtOffset(from, 27), serviceTypeId };
      const range = compare ? { ...period, from: movePeriod(period, -1).from } : period;
      if (
        periodLength(period) < 1 ||
        periodLength(period) > 366 ||
        !overviewSchema.safeParse(range).success
      ) {
        return null;
      }
      const setup = canViewDrafts
        ? await readSnapshot({
            ...scope,
            rights,
            view: rights.canCreate ? 'templates' : undefined,
          })
        : null;
      const types = setup?.types ?? (await publishedTypes(db, churchId, rights));
      const names = new Map(types.map((type) => [type.id, type.name]));
      const rows = await overviewRows({
        ...scope,
        period,
        range,
        coordinatorId,
        instant: calendar.instant,
      });
      const records = rows.filter((row) => row.date >= range.from && row.date <= range.to);
      const stats = coordinatorId
        ? await teamStats({
            ...scope,
            records: rows,
            matrixIds: new Set(records.map((row) => row.id)),
            period,
            coordinatorId,
          })
        : undefined;
      const { views, lineups } = await savedPresets(scope, {
        userId: options.userId ?? options.coordinatorId,
        teams: stats?.team.lineupTeams,
      });
      const plans = records.map(
        ({ times, version, service, upcoming, ...row }): OverviewSummary => {
          const positions = stats && !row.cancelled ? (stats.byPlan.get(row.id) ?? []) : undefined;
          return {
            ...row,
            ...(positions && { coverage: roleCoverage(positions) }),
            service: service ?? names.get(row.serviceTypeId) ?? '',
            services: times.map(({ id, time, dayOffset }) => ({
              serviceId: id,
              time: slotClock({ time, dayOffset }, row.date),
              ...(dayOffset && { dayOffset }),
              ...(positions && {
                coverage: roleCoverage(positions.filter((role) => appliesToService(role, id))),
              }),
            })),
            ...(upcoming.length > 0 &&
              !row.cancelled &&
              row.date >= period.from && {
                draft: {
                  version,
                  ...(stats && { roleIndexes: [...(stats.roleIndexes.get(row.id) ?? [])] }),
                },
              }),
          };
        },
      );
      const sources = await readCopySources({
        ...scope,
        rights,
        period,
        firstOnly: true,
      });
      const columns = await overviewColumns({
        ...scope,
        plans,
        view: parsed.data,
        canViewDrafts,
        music: Boolean(options.songs),
        byPlan: stats?.byPlan,
      });
      return {
        period,
        compare,
        types,
        plans,
        columns,
        ...(setup && { templates: setup.templates, canCopy: sources.length > 0 }),
        ...(views.length && { views }),
        ...(stats && { team: { ...stats.team, lineups } }),
      };
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  );
}

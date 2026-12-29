import {
  songArrangementTable as arrangement,
  songRevisionTable as revision,
  songTable as song,
} from '@sundae/app-songs/db';
import { and, eq, inArray, sql } from 'drizzle-orm';
import type {
  Appearance,
  HistoryView,
  MusicHistory,
  OrderItem,
  PlanSource,
  SongHistory,
  SongHistoryView,
} from '../../contracts';
import { initialHistory, songPageSize } from '../../History';
import type { PlannerRights } from '../../permissions';
import { dateAtOffset } from '../../Schedule';
import { historyQuerySchema, recallSchema } from '../../validations';
import {
  plannerCompletionTable as completion,
  plannerMusicAppearanceTable as appearance,
  plannerPlanTable as plan,
  plannerPositionTable as position,
  plannerServiceTypeTable as serviceType,
} from '../index';
import { currentRights, planFilter } from './Access';
import { churchCalendar } from './ChurchCalendar';
import { planStatus } from './Music';
import type { Scope } from './Music';
import { assignee, leaderAccounts, resolveOrder, roster } from './Volunteers';
import type { ChurchScope } from './Volunteers';

type MusicScope = Scope & { userId?: string; rights: PlannerRights };

const appearancePageSize = 12;
type HistoryPeriod = {
  rights: PlannerRights;
  churchId: string;
  from: string;
  through: string;
  instant: string;
};

// Lifetime boundaries follow service instants, even when two plans use
// different zones. The date shown and counted is always the plan's local date.
function visibleAppearance(rights: PlannerRights) {
  const filter = planFilter(rights);
  return filter
    ? sql`AND EXISTS (SELECT FROM ${plan} WHERE ${plan.churchId} = m.church_id AND ${plan.id} = m.plan_id AND ${filter})`
    : sql``;
}

function summaries(period: HistoryPeriod, view?: HistoryView) {
  const selected = !view;
  const { page, filter: rotation, search } = view ?? initialHistory;
  const instant = sql`${period.instant}::timestamptz`;
  const scope = sql`m.church_id = s.church_id AND m.song_id = s.id ${visibleAppearance(period.rights)}
    ${selected ? sql`AND (q."arrangementId" IS NULL OR m.arrangement_id = q."arrangementId")` : sql``}`;
  const recent = sql`m.date BETWEEN ${period.from}::date AND ${period.through}::date`;
  // Allow for services east of UTC on the first local day, then apply the exact date range.
  const earliest = sql`((${period.from}::date - 1)::timestamp AT TIME ZONE 'UTC')`;
  let filter = sql``;
  if (rotation === 'upcoming') {
    filter = sql`AND upcoming > 0`;
  } else if (rotation !== 'all') {
    filter = sql`AND rotation = ${rotation}`;
  }
  return sql`
    WITH totals AS (
      SELECT s.church_id, s.id AS "songId", s.title, planned.date AS "lastScheduled",
        latest.date AS "lastPerformed", scheduled, performed, upcoming,
        CASE WHEN earliest.date BETWEEN ${period.from}::date AND ${period.through}::date THEN 'introduced'
             WHEN latest.date IS NOT NULL AND NOT confirmed.active THEN 'inactive' END AS rotation
      FROM ${song} s
      LEFT JOIN LATERAL (
        SELECT m.date FROM ${appearance} m WHERE ${scope} AND NOT m.performed AND m.instant <= ${instant}
        ORDER BY m.instant DESC, m.plan_id DESC LIMIT 1
      ) planned ON true
      LEFT JOIN LATERAL (
        SELECT m.date FROM ${appearance} m WHERE ${scope} AND m.performed
        ORDER BY m.instant DESC, m.plan_id DESC LIMIT 1
      ) latest ON true
      LEFT JOIN LATERAL (
        SELECT m.date FROM ${appearance} m WHERE ${scope} AND m.performed
        ORDER BY m.instant, m.plan_id LIMIT 1
      ) earliest ON true
      CROSS JOIN LATERAL (
        SELECT count(*) FILTER (WHERE ${recent} AND m.instant <= ${instant})::int AS scheduled,
          count(*) FILTER (WHERE m.instant > ${instant})::int AS upcoming
        FROM ${appearance} m WHERE ${scope} AND NOT m.performed
          AND m.instant >= ${earliest}
      ) counts
      CROSS JOIN LATERAL (
        SELECT count(*) FILTER (WHERE ${recent})::int AS performed,
          count(*) FILTER (WHERE m.date >= ${period.from}::date) > 0 AS active
        FROM ${appearance} m WHERE ${scope} AND m.performed
          AND m.instant >= ${earliest}
      ) confirmed
      WHERE s.church_id = ${period.churchId} AND NOT s.archived
        ${selected ? sql`AND s.id = q."songId"` : sql``}
        ${search ? sql`AND strpos(lower(s.title), lower(${search})) > 0` : sql``}
    ), matches AS (
      SELECT * FROM totals
      WHERE ("lastScheduled" IS NOT NULL OR "lastPerformed" IS NOT NULL OR upcoming > 0) ${filter}
      ORDER BY title, "songId"
      LIMIT ${songPageSize + 1} OFFSET ${page * songPageSize}
    )
    SELECT "songId", title, "lastScheduled"::text, "lastPerformed"::text,
      scheduled, performed, upcoming, rotation, ARRAY(
        SELECT jsonb_build_object('id', a.id, 'name', a.name)
        FROM ${arrangement} a
        WHERE a.church_id = matches.church_id AND a.song_id = matches."songId"
          AND EXISTS (SELECT FROM ${appearance} m WHERE m.church_id = a.church_id
            AND m.song_id = a.song_id AND m.arrangement_id = a.id ${visibleAppearance(period.rights)})
        ORDER BY a.name, a.id
        LIMIT ${songPageSize + 1} OFFSET ${selected ? sql`coalesce(q."arrangementPage", 0) * ${songPageSize}::int` : sql`0`}
      ) AS arrangements
    FROM matches ORDER BY title, "songId"
  `;
}

// A correction can reorder performances. Number repeats in the planned service
// before matching by item and revision, independently of the displayed page.
const occurrence = sql`(
  SELECT jsonb_build_object('itemId', d.item->>'id', 'current', sequence, 'total', total)
  FROM (
    SELECT m.ordinal, m.revision_id, count(*) OVER () AS total,
      row_number() OVER (ORDER BY
        CASE d.items->m.ordinal->>'section' WHEN 'before' THEN 0 WHEN 'after' THEN 2 ELSE 1 END,
        m.ordinal) AS sequence
    FROM ${appearance} m
    WHERE m.church_id = d.church_id AND m.plan_id = d.plan_id AND m.service_id = d.service_id
      AND m.song_id = d.song_id AND NOT m.performed
  ) scheduled
  WHERE total > 1 AND scheduled.revision_id = d.revision_id
    AND d.items->scheduled.ordinal->>'id' = d.item->>'id'
)`;

function appearancePage(period: HistoryPeriod, upcoming: boolean) {
  const { churchId, instant } = period;
  const page = upcoming ? sql`q."upcomingPage"` : sql`q."pastPage"`;
  const direction = upcoming ? sql`ASC` : sql`DESC`;
  const order = sql`instant ${direction}, plan_id ${direction}, ordinal ${direction},
    performed ${direction}, service_id ${direction}`;
  const source = sql`FROM ${appearance} m WHERE church_id = ${churchId} ${visibleAppearance(period.rights)} AND song_id = q."songId"
    AND (q."arrangementId" IS NULL OR arrangement_id = q."arrangementId")`;
  // Stop each index scan at the end of the requested page. Merge those
  // locators before reading any private fields from the two documents.
  const offset = sql`${page}::bigint * ${appearancePageSize}::int`;
  const stream = upcoming
    ? sql``
    : sql`ORDER BY ${order} LIMIT ${offset} + ${appearancePageSize + 1}::int`;
  return sql`
    CASE WHEN ${page} IS NOT NULL THEN ARRAY(
        WITH paged AS MATERIALIZED (
          (SELECT * ${source} AND NOT performed AND instant ${upcoming ? sql`>` : sql`<=`} ${instant}::timestamptz ${stream})
          ${upcoming ? sql`` : sql`UNION ALL (SELECT * ${source} AND performed ${stream})`}
          ORDER BY ${order} LIMIT ${appearancePageSize + 1} OFFSET ${offset}
        ), details AS (
          SELECT w.*, p.archived, t.name AS service_name, p.service_order->'items' AS items, c.songs,
            CASE WHEN w.performed THEN c.songs->w.ordinal ELSE p.service_order->'items'->w.ordinal END AS item
          FROM paged w
          JOIN ${plan} p ON p.church_id = w.church_id AND p.id = w.plan_id
          JOIN ${serviceType} t ON t.church_id = p.church_id AND t.id = p.service_type_id
          JOIN ${song} s ON s.church_id = w.church_id AND s.id = w.song_id AND NOT s.archived
          LEFT JOIN ${completion} c ON c.church_id = w.church_id AND c.plan_id = w.plan_id AND c.service_id = w.service_id
        )
        SELECT jsonb_strip_nulls(to_jsonb(event)) FROM (
          SELECT plan_id AS "planId", service_id AS "serviceId", archived,
            coalesce(item->>'added' = 'true', false) AS added, date::text, clock AS time, service_name AS service,
            d.arrangement_id AS "arrangementId", r.revision, r.fields->>'arrangement' AS arrangement,
            item->>'leader' AS leader, item->>'key' AS key, item->>'placement' AS placement,
            CASE WHEN NOT performed AND item ?| '{memberId,positionId}' THEN jsonb_build_object(
              'id', item->>'id', 'memberId', item->>'memberId', 'positionId', item->>'positionId'
            ) END AS credit,
            CASE WHEN item->>'added' IS DISTINCT FROM 'true' THEN ${occurrence} END AS occurrence,
            CASE WHEN performed THEN 'performed' WHEN ${upcoming} THEN 'upcoming'
              WHEN EXISTS (SELECT FROM jsonb_array_elements(songs) report
                WHERE report->>'id' = item->>'id' AND report->>'revisionId' = item->>'revisionId'
                  AND report->>'skipped' = 'true') THEN 'skipped'
              ELSE 'scheduled' END AS evidence
          FROM details d JOIN ${revision} r ON r.church_id = d.church_id AND r.id = d.revision_id
          ORDER BY ${order}
        ) event
    ) END
  `;
}

// Every expanded row is read against the same snapshot as its totals. Keep
// both page limits inside the lateral query so a batch cannot read all events.
function reports(period: HistoryPeriod, details: SongHistoryView[]) {
  return sql`
    SELECT stats.*, ${appearancePage(period, false)} AS past, ${appearancePage(period, true)} AS coming
    FROM jsonb_to_recordset(${JSON.stringify(details)}::jsonb) AS q(
      "songId" text, "arrangementId" text, "arrangementPage" int, "pastPage" int, "upcomingPage" int
    )
    CROSS JOIN LATERAL (${summaries(period)}) stats
  `;
}

type HistoryEvent = Appearance & { credit?: Pick<OrderItem, 'id' | 'memberId' | 'positionId'> };

function eventPage(events: HistoryEvent[]) {
  return {
    rows: events.slice(0, appearancePageSize).map(({ credit: _credit, ...event }) => event),
    hasNext: events.length > appearancePageSize,
  };
}

type Summary = Omit<
  SongHistory,
  'moreArrangements' | 'lastScheduled' | 'lastPerformed' | 'rotation' | 'past' | 'coming'
> & {
  past?: HistoryEvent[] | null;
  coming?: HistoryEvent[] | null;
  lastScheduled: string | null;
  lastPerformed: string | null;
  rotation: SongHistory['rotation'] | null;
};

// Resolve linked names in one batch across the requested pages. Performed credits
// come from the saved report and never follow changes to the roster.
async function resolveHistoryLeaders(scope: ChurchScope, rows: Summary[]) {
  const linked = rows
    .flatMap(({ past, coming }) => [...(past ?? []), ...(coming ?? [])])
    .flatMap((event) => (event.credit ? [{ ...event.credit, leader: event.leader, event }] : []));
  if (!linked.length) {
    return;
  }
  const ids = linked.flatMap((item) => (item.positionId ? [item.positionId] : []));
  const positions = ids.length
    ? await scope.db
        .select()
        .from(position)
        .where(and(eq(position.churchId, scope.churchId), inArray(position.id, ids)))
    : [];
  const accounts = await leaderAccounts(scope, { positions, orders: [{ items: linked }] });
  const byPlan = Map.groupBy(positions, (row) => row.planId);
  for (const [planId, items] of Map.groupBy(linked, (item) => item.event.planId)) {
    const { order } = resolveOrder({
      order: { items, targetMinutes: null },
      positions: byPlan.get(planId) ?? [],
      accounts,
    });
    for (const item of order.items) {
      item.event.leader = item.leader;
    }
  }
}

export async function readMusicHistory(
  scope: MusicScope & { query?: unknown; now?: Date },
): Promise<MusicHistory | null> {
  const { db, churchId } = scope;
  const parsed = historyQuerySchema.safeParse(
    scope.query === undefined ? initialHistory : scope.query,
  );
  if (!scope.rights.canViewHistory || !scope.songs || !parsed.success) {
    return null;
  }
  const calendar = await churchCalendar(scope);
  if (!calendar) {
    return null;
  }
  const { today: through, instant } = calendar;
  const from = dateAtOffset(through, -89);
  const query = parsed.data;
  const rights = await currentRights(scope, calendar.restrictions);
  if (!rights.canViewHistory) {
    return null;
  }
  const period = { churchId, instant, from, through, rights };
  const result = await db.execute<Summary>(
    'page' in query
      ? summaries(period, query)
      : reports(period, 'details' in query ? query.details : [query]),
  );
  await resolveHistoryLeaders({ db, churchId }, result.rows);
  const songs = result.rows.slice(0, songPageSize).map(({ past, coming, ...row }): SongHistory => ({
    ...row,
    lastScheduled: row.lastScheduled ?? undefined,
    lastPerformed: row.lastPerformed ?? undefined,
    rotation: row.rotation ?? undefined,
    arrangements: row.arrangements.slice(0, songPageSize),
    moreArrangements: row.arrangements.length > songPageSize,
    ...(past && { past: eventPage(past) }),
    ...(coming && { coming: eventPage(coming) }),
  }));
  return { from, through, songs, hasNext: result.rows.length > songPageSize };
}

async function selectedLeader(
  scope: MusicScope & { target: PlanSource },
  input: { positionId?: string; memberId?: string },
) {
  if (input.memberId) {
    if (!scope.coordinatorId) {
      return null;
    }
    const accounts = await roster(scope, [input.memberId]);
    return accounts.get(input.memberId)?.userId;
  }
  if (!input.positionId) {
    return null;
  }
  // Editors can see a position's assignee only after the plan links that position.
  const [selected] = await scope.db
    .select({ userId: position.userId, membership: position.membership })
    .from(position)
    .innerJoin(plan, and(eq(plan.churchId, position.churchId), eq(plan.id, position.planId)))
    .where(
      and(
        eq(plan.churchId, scope.churchId),
        eq(plan.id, scope.target.id),
        eq(plan.version, scope.target.version),
        eq(position.id, input.positionId),
        eq(position.status, 'accepted'),
        scope.coordinatorId
          ? undefined
          : sql`${plan.order}->'items' @> ${JSON.stringify([{ positionId: input.positionId }])}::jsonb`,
      ),
    );
  if (!selected?.userId) {
    return null;
  }
  return assignee(selected, await roster(scope, [selected.userId]))?.userId;
}

export async function recallKey(
  scope: MusicScope & { target: PlanSource; serviceTypeVersion?: number; input: unknown },
) {
  const parsed = recallSchema.safeParse(scope.input);
  if (
    !parsed.success ||
    !scope.rights.canEditOrder ||
    !scope.rights.canViewHistory ||
    !scope.songs
  ) {
    return null;
  }
  const status = await planStatus(scope);
  if (!status?.music || status.changed) {
    return null;
  }
  const input = parsed.data;
  const leader = await selectedLeader(scope, input);
  if (!leader) {
    return null;
  }
  const [chart] = await scope.db
    .select({ arrangementId: revision.arrangementId, songId: song.id })
    .from(revision)
    .innerJoin(
      arrangement,
      and(eq(arrangement.churchId, revision.churchId), eq(arrangement.id, revision.arrangementId)),
    )
    .innerJoin(song, and(eq(song.churchId, arrangement.churchId), eq(song.id, arrangement.songId)))
    .where(
      and(
        eq(revision.churchId, scope.churchId),
        eq(revision.id, input.revisionId),
        eq(song.archived, false),
      ),
    );
  if (!chart) {
    return null;
  }
  const rights = await currentRights(scope);
  if (!rights.canEditOrder || !rights.canViewHistory) {
    return null;
  }
  const result = await scope.db.execute<{ key: string; date: string }>(sql`
    SELECT m.date::text AS date, c.songs->m.ordinal->>'key' AS key
    FROM ${appearance} m
    JOIN ${completion} c ON c.church_id = m.church_id AND c.plan_id = m.plan_id AND c.service_id = m.service_id
    WHERE m.church_id = ${scope.churchId} AND m.song_id = ${chart.songId}
      AND m.arrangement_id = ${chart.arrangementId} AND m.performed ${visibleAppearance(rights)}
      AND c.songs->m.ordinal->>'memberId' = ${leader}
    ORDER BY m.instant DESC, m.plan_id DESC, m.ordinal DESC, m.service_id DESC LIMIT 1
  `);
  const [last] = result.rows;
  return last && last.key !== input.key && last.key.endsWith('m') === input.key.endsWith('m')
    ? last
    : null;
}

import { churchTable } from '@sundae/app-churches/db';
import { and, inArray, ne, sql } from 'drizzle-orm';
import type { Proposal } from '../../Availability';
import type { Block, CombinedEntry } from '../../contracts';
import {
  plannerAvailabilityTable as profile,
  plannerPlanTable as plan,
  plannerPositionTable as position,
  plannerUnavailableTable as unavailable,
} from '../index';
import { pageSize } from './PlanIndex';
import { positionSlots } from './Slots';
import type { ChurchScope } from './Volunteers';
import { plannerAccounts } from './Volunteers';

type Membership = { church: string; person: string; membership: string };

function currentDuties(members: Membership[]) {
  return sql`
    FROM jsonb_to_recordset(${JSON.stringify(members)}::jsonb) permitted(church text,person text,membership text,types jsonb)
    JOIN ${position} ON ${position.churchId}=permitted.church AND ${position.userId}=permitted.person
      AND ${position.membership}=permitted.membership
    JOIN ${plan} ON ${plan.churchId}=${position.churchId} AND ${plan.id}=${position.planId}
    CROSS JOIN LATERAL (${positionSlots}) duty
    WHERE (permitted.types IS NULL OR permitted.types ? ${plan.serviceTypeId}) AND NOT ${plan.archived} AND NOT ${plan.cancelled} AND ${position.requestId} IS NOT NULL`;
}

// Only the account owner can request this view. The page boundary must not hide an overlap.
export async function combinedSchedule(scope: ChurchScope & { userId: string }, page: number) {
  const { db, userId } = scope;
  const accounts = await plannerAccounts(db, { userIds: [userId] });
  const members = accounts.map((row) => ({
    church: row.churchId,
    person: userId,
    membership: row.account.membership,
    types: row.account.rights.restriction?.serviceTypeIds,
  }));
  const result = await db.execute<CombinedEntry>(sql`
    WITH upcoming AS MATERIALIZED (
      SELECT ${position.churchId} AS church_id,${position.id} AS role_id,${position.planId} AS plan_id,
        ${position.name} AS role, ${position.status} AS status, ${plan.timezone} AS timezone, duty.*
      ${currentDuties(members)}
        AND ${position.status} IN ('pending','accepted') AND duty.ends_at > CURRENT_TIMESTAMP
    )
    SELECT ${churchTable.name} AS church, u.role, u.status, u.timezone, u.kind,
      (extract(epoch from u.starts_at)*1000)::float8 AS start,
      (extract(epoch from u.ends_at)*1000)::float8 AS "end",
      EXISTS (SELECT FROM upcoming other
        WHERE other.starts_at < u.ends_at AND u.starts_at < other.ends_at
          AND (other.church_id <> u.church_id OR (other.role_id <> u.role_id
            AND (other.plan_id <> u.plan_id OR u.shared_id IS NULL OR other.shared_id IS DISTINCT FROM u.shared_id)))) AS overlap
    FROM upcoming u JOIN ${churchTable} ON ${churchTable.id}=u.church_id
    ORDER BY (u.status = 'pending') DESC,u.starts_at,u.church_id,u.role_id,u.service_id,u.shared_id
    LIMIT ${pageSize + 1} OFFSET ${page * pageSize}`);
  return { combined: result.rows.slice(0, pageSize), hasNext: result.rows.length > pageSize };
}

type Shared = { blocks: Block[]; busy: { start: number; end: number }[] };

// Neither a church identifier nor the source of a conflict leaves this lookup.
export async function sharedAvailability(
  scope: ChurchScope,
  options: {
    users: string[];
    intervals: Proposal['intervals'];
    now: number;
  },
) {
  const shared = new Map<string, Shared>();
  const { users, intervals, now } = options;
  if (!users.length || !intervals.length) {
    return shared;
  }
  const { db, churchId } = scope;
  const sources = await db
    .select({
      churchId: profile.churchId,
      userId: profile.userId,
      membership: profile.membership,
      blocks: sql<Block[]>`${profile.settings}->'blocks'`,
    })
    .from(profile)
    .where(
      and(
        ne(profile.churchId, churchId),
        inArray(profile.userId, users),
        sql`${profile.settings}->'sharing'='true'::jsonb`,
      ),
    );
  if (!sources.length) {
    return shared;
  }
  const accounts = await plannerAccounts(db, {
    churchIds: [...new Set(sources.map((row) => row.churchId))],
    userIds: users,
  });
  const members: Membership[] = [];
  for (const source of sources) {
    if (
      accounts.some(
        (row) =>
          row.churchId === source.churchId &&
          row.account.userId === source.userId &&
          row.account.membership === source.membership,
      )
    ) {
      members.push({
        church: source.churchId,
        person: source.userId,
        membership: source.membership,
      });
      const data = shared.get(source.userId) ?? { blocks: [], busy: [] };
      data.blocks.push(...source.blocks);
      shared.set(source.userId, data);
    }
  }
  if (!members.length) {
    return shared;
  }
  const ranges = intervals.map(
    ({ start, end }) => `[${new Date(start).toISOString()},${new Date(end).toISOString()})`,
  );
  const duties = await db.execute<{ userId: string; start: number; end: number }>(sql`
    SELECT ${position.userId} AS "userId", (extract(epoch from starts_at)*1000)::float8 AS start,
      (extract(epoch from ends_at)*1000)::float8 AS "end"
    ${currentDuties(members)}
      AND ${position.status}='accepted' AND ends_at > ${new Date(now).toISOString()}::timestamptz
      AND tstzrange(starts_at,ends_at,'[)') && ${`{${ranges.join(',')}}`}::tstzmultirange`);
  for (const row of duties.rows) {
    shared.get(row.userId)?.busy.push(row);
  }
  const days = await db.execute<{ userId: string; date: string; timezone: string }>(sql`
    SELECT ${unavailable.userId} AS "userId",${unavailable.date}::text AS date,${churchTable.timezone} AS timezone
    FROM jsonb_to_recordset(${JSON.stringify(members)}::jsonb) permitted(church text,person text)
    JOIN ${unavailable} ON ${unavailable.churchId}=permitted.church AND ${unavailable.userId}=permitted.person
    JOIN ${churchTable} ON ${churchTable.id}=permitted.church`);
  for (const row of days.rows) {
    shared.get(row.userId)?.blocks.push({
      id: row.date,
      from: row.date,
      through: row.date,
      repeat: 'daily',
      hours: null,
      timezone: row.timezone,
    });
  }
  return shared;
}

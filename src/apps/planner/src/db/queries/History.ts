import { churchTable } from '@sundae/app-churches/db';
import {
  songArrangementTable as arrangement,
  songRevisionTable as revision,
  songTable as song,
} from '@sundae/app-songs/db';
import { and, eq, sql } from 'drizzle-orm';
import * as z from 'zod';
import type { PlanSource } from '../../contracts';
import type { Evidence } from '../../History';
import { summarizeHistory } from '../../History';
import { localDate } from '../../Schedule';
import { recallSchema } from '../../validations';
import {
  plannerCompletionTable as completion,
  plannerPublicationTable as publication,
} from '../index';
import { planStatus } from './Music';
import type { Scope } from './Music';
import { assignee, positionsFor, roster } from './Volunteers';

type MusicScope = Scope & { canEdit: boolean };

// Expand just the approved service times. Keep the two sources separate even
// when a later publication has replaced a chart or removed a scheduled item.
const slots = sql`
  SELECT p.church_id, p.id, p.date, p.archived, p.service_name, slot->>'time' AS clock,
    ((p.date + (slot->>'time')::time) AT TIME ZONE p.timezone) AS instant,
    slot->>'id' AS service_id, p.service_order->'items' AS planned, c.songs AS actual
  FROM ${publication} p
  CROSS JOIN LATERAL jsonb_array_elements(p.times) slot
  LEFT JOIN ${completion} c ON c.church_id = p.church_id AND c.plan_id = p.id AND c.service_id = slot->>'id'
  WHERE slot->>'kind' = 'service' AND (NOT p.archived OR c.token IS NOT NULL) AND NOT p.cancelled`;

export async function readMusicHistory(scope: MusicScope & { songId?: string }) {
  const { db, churchId, songs, songId } = scope;
  if (!scope.canEdit || !songs || (songId !== undefined && !z.uuid().safeParse(songId).success)) {
    return null;
  }
  const [church] = await db
    .select({ timezone: churchTable.timezone })
    .from(churchTable)
    .where(eq(churchTable.id, churchId));
  if (!church) {
    return null;
  }
  const result = await db.execute<Evidence>(sql`
    WITH services AS (${slots} AND p.church_id = ${churchId}),
    appearances AS (
      SELECT s.church_id, s.id, s.date, s.archived, s.service_name, s.clock, s.instant, item, ordinal, CASE
        WHEN instant > CURRENT_TIMESTAMP THEN 'upcoming'
        WHEN EXISTS (SELECT FROM jsonb_array_elements(actual) report
          WHERE report->>'id' = item->>'id' AND report->>'revisionId' = item->>'revisionId'
            AND report->>'skipped' = 'true') THEN 'skipped'
        ELSE 'scheduled' END AS evidence
      FROM services s, jsonb_array_elements(planned) WITH ORDINALITY AS entry(item, ordinal)
      WHERE item->>'revisionId' IS NOT NULL AND
        (item->>'serviceIds' IS NULL OR item->'serviceIds' ? service_id)
      UNION ALL
      SELECT s.church_id, s.id, s.date, s.archived, s.service_name, s.clock, s.instant, item, ordinal, 'performed'
      FROM services s, jsonb_array_elements(actual) WITH ORDINALITY AS entry(item, ordinal)
      WHERE item->>'skipped' = 'false'
    )
    SELECT s.id AS "planId", s.archived, coalesce(item->>'added' = 'true', false) AS added, s.date::text AS date, s.clock AS time, s.service_name AS service,
      song.id AS "songId", song.title, r.arrangement_id AS "arrangementId", r.revision, r.fields->>'arrangement' AS arrangement,
      item->>'leader' AS leader, item->>'key' AS key, evidence
    FROM appearances s
    JOIN ${revision} r ON r.church_id = s.church_id AND r.id = item->>'revisionId'
    JOIN ${arrangement} a ON a.church_id = r.church_id AND a.id = r.arrangement_id
    JOIN ${song} song ON song.church_id = a.church_id AND song.id = a.song_id
    WHERE NOT song.archived ${songId ? sql`AND song.id = ${songId}` : sql``}
    ORDER BY instant, s.id, ordinal, evidence DESC
  `);
  return summarizeHistory(result.rows, localDate(church.timezone));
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
  const positions = await positionsFor(scope, scope.target.id);
  const selected = positions.find((row) => row.id === input.positionId);
  if (selected?.status !== 'accepted' || !selected.userId) {
    return null;
  }
  return assignee(selected, await roster(scope, [selected.userId]))?.userId;
}

export async function recallKey(scope: MusicScope & { target: PlanSource; input: unknown }) {
  const parsed = recallSchema.safeParse(scope.input);
  if (!parsed.success || !scope.canEdit || !scope.songs || scope.target.source !== 'draft') {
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
    .select({ arrangementId: revision.arrangementId })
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
  const result = await scope.db.execute<{ key: string; date: string }>(sql`
    WITH services AS (${slots} AND p.church_id = ${scope.churchId} AND c.token IS NOT NULL)
    SELECT s.date::text AS date, item->>'key' AS key
    FROM services s
    CROSS JOIN LATERAL jsonb_array_elements(actual) WITH ORDINALITY AS entry(item, ordinal)
    JOIN ${revision} r ON r.church_id = s.church_id AND r.id = item->>'revisionId'
    WHERE r.arrangement_id = ${chart.arrangementId} AND item->>'memberId' = ${leader}
      AND item->>'skipped' = 'false'
    ORDER BY instant DESC, s.id DESC, ordinal DESC LIMIT 1
  `);
  const [last] = result.rows;
  return last && last.key !== input.key && last.key.endsWith('m') === input.key.endsWith('m')
    ? last
    : null;
}

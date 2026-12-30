import { churchOwnerType } from '@sundae/app-churches/storage';
import { organizationOwnerType } from '@sundae/app-organizations/storage';
import type { DbExecutor } from '@sundae/libs/db';
import type { AppRuntime } from '@sundae/libs/registry';
import { buildObjectKey } from '@sundae/libs/storage/keys';
import { and, desc, eq, gte, lte, sql } from 'drizzle-orm';
import type { SongsChange, UsageQuery, UsageReport } from '../../contracts';
import { songReportResource } from '../../contracts';
import { pageSize } from '../../Library';
import { usageCsv } from '../../Usage';
import { usageQuerySchema } from '../../validations';
import {
  songArrangementTable as arrangement,
  songRevisionTable as revision,
  songTable as song,
  songUsageTable as usage,
} from '../index';

type Scope = { db: DbExecutor; churchId: string };

export async function changeUsage(
  scope: Scope,
  change: Extract<SongsChange, { type: 'usage' | 'removeUsage' }>,
) {
  const { db, churchId } = scope;
  const { id, version } = change.type === 'usage' ? change.entry : change;
  const current = and(eq(usage.churchId, churchId), eq(usage.id, id), eq(usage.version, version));
  if (change.type === 'removeUsage') {
    const [removed] = await db.delete(usage).where(current).returning({ id: usage.id });
    return removed ? 'ok' : 'conflict';
  }
  const { revisionId } = change.entry;
  if (version === 0) {
    const [chart] = await db
      .select({ id: revision.id })
      .from(revision)
      .where(and(eq(revision.churchId, churchId), eq(revision.id, revisionId)));
    if (!chart) {
      return 'invalid';
    }
    // The reader names the row, so a replayed first save must report the clash
    // rather than raise a unique violation.
    const [created] = await db
      .insert(usage)
      .values({ ...change.entry, churchId, version: 1 })
      .onConflictDoNothing()
      .returning({ id: usage.id });
    return created ? 'ok' : 'conflict';
  }
  const [updated] = await db
    .update(usage)
    .set({ ...change.entry, version: version + 1 })
    .where(and(current, eq(usage.revisionId, revisionId)))
    .returning({ id: usage.id });
  return updated ? 'ok' : 'conflict';
}

function usageRows(options: Scope & { canEdit: boolean; query: UsageQuery }) {
  const { db, churchId, canEdit, query } = options;
  return db
    .select({
      id: usage.id,
      version: usage.version,
      revisionId: usage.revisionId,
      date: usage.date,
      key: usage.key,
      printed: usage.printed,
      projected: usage.projected,
      recorded: usage.recorded,
      translated: usage.translated,
      credits: usage.credits,
      source: usage.source,
      ccli: usage.ccli,
      revision: revision.revision,
      title: sql<string>`${revision.fields}->>'title'`,
      arrangement: sql<string>`${revision.fields}->>'arrangement'`,
      writer: sql<string>`${revision.fields}->>'writer'`,
      artist: sql<string>`${revision.fields}->>'artist'`,
      arrangementId: arrangement.id,
      songId: song.id,
      totals: {
        uses: sql`count(*) over ()`.mapWith(Number),
        printed: sql`sum(${usage.printed}) over ()`.mapWith(Number),
        projected: sql`sum(${usage.projected}) over ()`.mapWith(Number),
        recorded: sql`sum(${usage.recorded}) over ()`.mapWith(Number),
        translated: sql`sum(${usage.translated}) over ()`.mapWith(Number),
      },
    })
    .from(usage)
    .innerJoin(
      revision,
      and(eq(revision.churchId, usage.churchId), eq(revision.id, usage.revisionId)),
    )
    .innerJoin(
      arrangement,
      and(eq(arrangement.churchId, revision.churchId), eq(arrangement.id, revision.arrangementId)),
    )
    .innerJoin(song, and(eq(song.churchId, arrangement.churchId), eq(song.id, arrangement.songId)))
    .where(
      and(
        eq(usage.churchId, churchId),
        canEdit ? undefined : eq(song.archived, false),
        query.songId ? eq(song.id, query.songId) : undefined,
        query.arrangementId ? eq(arrangement.id, query.arrangementId) : undefined,
        query.from ? gte(usage.date, query.from) : undefined,
        query.to ? lte(usage.date, query.to) : undefined,
      ),
    )
    .orderBy(desc(usage.date), song.id, arrangement.id, usage.id);
}

export async function readUsage(
  options: Scope & {
    canEdit: boolean;
    query: UsageQuery;
    page: number;
  },
): Promise<UsageReport | null> {
  if (!options.canEdit && !options.query.songId) {
    return null;
  }
  let { page } = options;
  let rows = await usageRows(options)
    .limit(pageSize)
    .offset(page * pageSize);
  // A deletion can remove the requested page. Window totals need a row to carry them.
  if (page > 0 && !rows.length) {
    page = 0;
    rows = await usageRows(options).limit(pageSize);
  }
  return {
    page,
    entries: rows.map(({ totals: _totals, ...entry }) => entry),
    totals: rows[0]?.totals ?? { uses: 0, printed: 0, projected: 0, recorded: 0, translated: 0 },
  };
}

export async function exportUsage(options: {
  runtime: AppRuntime;
  organizationId: string;
  churchId: string;
  userId: string;
  canEdit: boolean;
  query: unknown;
}) {
  const { runtime, churchId, organizationId, userId, canEdit } = options;
  const parsed = usageQuerySchema.safeParse(options.query);
  if (!canEdit || !parsed.success) {
    return null;
  }
  const rows = await usageRows({ db: runtime.db, churchId, canEdit, query: parsed.data });
  // Name the report after the editor who asked for it, so each export replaces
  // that editor's last one. A fresh name every time would leave the church's
  // prefix growing for as long as anyone runs reports, with no one to clear it.
  const key = buildObjectKey({
    owners: [
      { type: organizationOwnerType, id: organizationId },
      { type: churchOwnerType, id: churchId },
    ],
    resource: songReportResource,
    name: `${userId}.csv`,
  });
  await runtime.storage.put({
    key,
    contentType: 'text/csv; charset=utf-8',
    body: new TextEncoder().encode(usageCsv(rows)),
  });
  return key;
}

import type { Database, DbExecutor } from '@sundae/libs/db';
import { and, desc, eq, inArray, or, sql } from 'drizzle-orm';
import type {
  Collection,
  Song,
  SongLookup,
  SongLookupResult,
  SongsQuery,
  SongsSnapshot,
} from '../../contracts';
import {
  initialFilters,
  libraryMatches,
  libraryPage,
  pageSize,
  pickerPage,
  selectedCollection,
} from '../../Library';
import { defaultPreferences } from '../../Preferences';
import { searchNeedle } from '../../Search';
import { songLookupSchema, songsQuerySchema } from '../../validations';
import {
  songArrangementTable as arrangement,
  songCollectionEntryTable as entry,
  songCollectionTable as collectionTable,
  songPreferencesTable as preference,
  songRevisionTable as revision,
  songTable as song,
} from '../index';
import { canClaimCollection } from './CollectionOwnership';

type Reader = { churchId: string; userId: string; canEdit: boolean };

function visibleCollections(reader: Pick<Reader, 'churchId' | 'userId'>) {
  return and(
    eq(collectionTable.churchId, reader.churchId),
    or(eq(collectionTable.ownerId, reader.userId), eq(collectionTable.isPublic, true)),
  );
}

const arrangementJoin = and(
  eq(revision.churchId, arrangement.churchId),
  eq(revision.arrangementId, arrangement.id),
);
const songJoin = and(eq(arrangement.churchId, song.churchId), eq(arrangement.songId, song.id));

const versionSummary = {
  id: arrangement.id,
  revision: revision.revision,
  revisionId: revision.id,
  publishedAt: revision.publishedAt,
  arrangement: sql<string>`${revision.fields}->>'arrangement'`,
  key: sql<Song['key']>`${revision.fields}->>'key'`,
};

type LibraryQuery = Reader & Extract<SongsQuery, { section: 'library' }>;

// Matches the stored search text of the current revision, folded exactly as findSongs folds
// a query, so Postgres keeps the rows the application would have kept. The needle is a
// literal: escape what LIKE would otherwise read as a wildcard.
function matchesSearch(search?: string) {
  const needle = searchNeedle(search ?? '');
  const pattern = `%${needle.replaceAll(/[\\%_]/gu, String.raw`\$&`)}%`;
  return needle ? sql`${revision.search} like ${pattern}` : undefined;
}

// Everything the library shows comes from the current revision of each arrangement, so one
// predicate bounds both the ranking of songs and the rows fetched for the open page.
function libraryFilter(options: LibraryQuery & { favorites: string[] }) {
  const { churchId, archived = false, filters, favorites } = options;
  return and(
    eq(arrangement.churchId, churchId),
    eq(song.archived, archived),
    matchesSearch(options.search),
    filters.key ? eq(sql`${revision.fields}->>'key'`, filters.key) : undefined,
    filters.tab === 'favorites' ? inArray(song.id, favorites) : undefined,
  );
}

const currentRevision = and(arrangementJoin, eq(revision.revision, arrangement.revision));

// Browser history can restore a link after the member has changed the filters. Resolve the
// linked arrangement first: Postgres cannot drop a filter the song no longer satisfies.
async function linkedFilters(db: DbExecutor, options: LibraryQuery & { favorites: string[] }) {
  const { filters, favorites } = options;
  if (!options.song || (!filters.key && filters.tab !== 'favorites')) {
    return filters;
  }
  const [linked] = await db
    .select({ songId: song.id, key: sql<Song['key']>`${revision.fields}->>'key'` })
    .from(arrangement)
    .innerJoin(song, songJoin)
    .innerJoin(revision, currentRevision)
    .where(and(eq(arrangement.churchId, options.churchId), eq(arrangement.id, options.song)));
  if (!linked) {
    return filters;
  }
  return {
    ...filters,
    key: filters.key === linked.key ? filters.key : undefined,
    tab:
      filters.tab === 'favorites' && !favorites.includes(linked.songId) ? 'all_songs' : filters.tab,
  };
}

// Rank parents before fetching their arrangements. This keeps every library read, including
// a search and a deep link, bounded between Postgres and the application server.
async function browseWindow(db: DbExecutor, options: LibraryQuery & { favorites: string[] }) {
  const { archived = false, filters, previewId } = options;
  if (archived && !options.canEdit) {
    return null;
  }
  const direction = filters.descending ? sql`desc` : sql`asc`;
  const recent = filters.descending ? sql`asc` : sql`desc`;
  const order =
    filters.tab === 'recent'
      ? sql`max(${revision.publishedAt}) ${recent}, ${song.title} ${direction}, ${song.id} ${direction}`
      : sql`${song.title} ${direction}, min(${arrangement.name}) ${direction}, ${song.id} ${direction}`;
  const ranked = db.$with('ranked').as(
    db
      .select({
        id: song.id,
        page: sql<number>`((row_number() over (order by ${order}) - 1) / ${pageSize})::int`.as(
          'page',
        ),
        total: sql<number>`count(*) over ()::int`.as('total'),
        linked: sql<boolean>`bool_or(${arrangement.id} = ${options.song ?? previewId ?? null})`.as(
          'linked',
        ),
      })
      .from(song)
      .innerJoin(arrangement, songJoin)
      .innerJoin(revision, currentRevision)
      .where(libraryFilter(options))
      .groupBy(song.title, song.id),
  );
  const rows = await db.with(ranked).select().from(ranked).where(sql`
    ${ranked.page} = coalesce(
      (select page from ranked where linked),
      least(${filters.page}, (${ranked.total} - 1) / ${pageSize})
    )
  `);
  const count = rows[0]?.total ?? 0;
  const page = rows[0]?.page ?? 0;
  return {
    ids: rows.map((row) => row.id),
    bounds: {
      filters: { ...filters, page },
      page,
      count,
      start: page * pageSize,
      lastPage: Math.max(0, Math.ceil(count / pageSize) - 1),
    },
  };
}

// Postgres decides which arrangements match. Only the open page needs its source text, for
// the lyric excerpt, and that text never travels to the browser with the result rows.
async function currentRows(
  db: DbExecutor,
  options: Reader & {
    archived?: boolean;
    search?: string;
    ids?: string[];
    limit?: { offset: number; rows: number };
  },
) {
  const { churchId, archived = false, canEdit, search, ids, limit } = options;
  if ((archived && !canEdit) || ids?.length === 0) {
    return [];
  }
  const query = db
    .select({
      ...versionSummary,
      songId: song.id,
      tempo: sql<number>`(${revision.fields}->>'tempo')::integer`,
      title: song.title,
      writer: song.writer,
      artist: song.artist,
      arrangement: arrangement.name,
      chart: search?.trim() ? sql<string>`${revision.fields}->>'chart'` : sql<string>`''`,
    })
    .from(arrangement)
    .innerJoin(song, songJoin)
    .innerJoin(revision, currentRevision)
    .where(
      and(
        eq(arrangement.churchId, churchId),
        eq(song.archived, archived),
        matchesSearch(search),
        ids ? inArray(song.id, ids) : undefined,
      ),
    )
    .orderBy(song.title, arrangement.name, song.id, arrangement.id)
    .$dynamic();
  const rows = await (limit ? query.limit(limit.rows).offset(limit.offset) : query);
  return rows.map((row) => ({ ...row, publishedAt: row.publishedAt.toISOString() }));
}

// Only pass IDs resolved from a visible collection, a current page, or an authorized lookup.
async function readCharts(
  db: DbExecutor,
  options: { churchId: string; ids: string[]; activeOnly?: boolean },
) {
  const { churchId, ids, activeOnly } = options;
  if (!ids.length) {
    return [];
  }
  const rows = await db
    .select({
      id: arrangement.id,
      songId: song.id,
      version: song.version,
      archived: song.archived,
      revision: revision.revision,
      revisionId: revision.id,
      publishedAt: revision.publishedAt,
      publishedBy: revision.publishedBy,
      fields: revision.fields,
    })
    .from(revision)
    .innerJoin(arrangement, arrangementJoin)
    .innerJoin(song, songJoin)
    .where(
      and(
        eq(revision.churchId, churchId),
        inArray(revision.id, ids),
        activeOnly ? eq(song.archived, false) : undefined,
      ),
    );
  return rows.map(({ fields, publishedAt, ...row }) => ({
    ...fields,
    ...row,
    publishedAt: publishedAt.toISOString(),
  }));
}

export async function lookupSong(
  options: Reader & { db: DbExecutor; query: SongLookup },
): Promise<SongLookupResult> {
  const { db, churchId, canEdit } = options;
  const query = songLookupSchema.parse(options.query);
  const { type } = query;
  switch (type) {
    case 'picker': {
      // One page of matches, plus the row that proves another page follows.
      const rows = await currentRows(db, {
        ...options,
        search: query.search,
        limit: { offset: query.page * pageSize, rows: pageSize + 1 },
      });
      const results = pickerPage(rows, { search: query.search, page: 0 });
      // An empty page past the last one still belongs to a library that holds songs.
      const empty =
        rows.length === 0 &&
        !(await db.$count(song, and(eq(song.churchId, churchId), eq(song.archived, false))));
      return { type, results: { ...results, empty } };
    }
    case 'titles': {
      const titles = await db
        .select({ title: song.title })
        .from(song)
        .where(and(eq(song.churchId, churchId), eq(song.archived, false)));
      return { type, titles: titles.map((row) => row.title) };
    }
    case 'versions': {
      const rows = await db
        .select(versionSummary)
        .from(arrangement)
        .innerJoin(song, songJoin)
        .innerJoin(revision, arrangementJoin)
        .where(
          and(
            eq(arrangement.churchId, churchId),
            eq(arrangement.songId, query.songId),
            query.arrangementId ? eq(arrangement.id, query.arrangementId) : undefined,
            canEdit ? undefined : eq(song.archived, false),
          ),
        )
        .orderBy(
          desc(eq(revision.revision, arrangement.revision)),
          arrangement.name,
          desc(revision.revision),
        );
      return {
        type,
        versions: rows.map((row) => ({ ...row, publishedAt: row.publishedAt.toISOString() })),
      };
    }
    case 'revision': {
      const [chart] = await readCharts(db, {
        churchId,
        ids: [query.revisionId],
        activeOnly: !canEdit,
      });
      return { type, song: chart };
    }
    default: {
      throw new Error('Invalid song lookup');
    }
  }
}

async function readCollections(db: DbExecutor, reader: Reader & { arrangementIds?: string[] }) {
  const { userId, churchId, arrangementIds } = reader;
  const isOwner = sql<boolean>`coalesce(${collectionTable.ownerId} = ${userId}, false)`;
  const inCollection = and(
    eq(entry.churchId, collectionTable.churchId),
    eq(entry.collectionId, collectionTable.id),
  );
  // Filter the join so the picker keeps even collections with no matching appearances.
  const revisions = arrangementIds
    ? db
        .select({ id: revision.id })
        .from(revision)
        .where(
          and(eq(revision.churchId, churchId), inArray(revision.arrangementId, arrangementIds)),
        )
    : undefined;
  const rows = await db
    .select({
      id: collectionTable.id,
      title: collectionTable.title,
      isPublic: collectionTable.isPublic,
      isOwner,
      canClaim: reader.canEdit ? canClaimCollection({ db, ...reader }) : sql<boolean>`false`,
      version: collectionTable.version,
      ...(revisions && { entryCount: db.$count(entry, inCollection) }),
      entry: { id: entry.id, key: entry.key, revisionId: entry.revisionId },
    })
    .from(collectionTable)
    .leftJoin(entry, and(inCollection, revisions && inArray(entry.revisionId, revisions)))
    .where(visibleCollections(reader))
    .orderBy(desc(collectionTable.updatedAt), collectionTable.id, entry.position);

  const collections = new Map<string, Collection>();
  const pinnedIds = new Set<string>();
  for (const { entry: appearance, ...row } of rows) {
    const collection = collections.get(row.id) ?? { ...row, entries: [] };
    if (appearance) {
      collection.entries.push(appearance);
      if (revisions) {
        pinnedIds.add(appearance.revisionId);
      }
    }
    collections.set(row.id, collection);
  }
  return { collections: [...collections.values()], pinnedIds: [...pinnedIds] };
}

/**
 * Rechecks sharing without replacing a musician's open chart or rehearsal order.
 * @param options - Database and verified church.
 * @returns IDs of collections still shared with the church.
 */
export async function readPublicCollectionIds(options: { db: DbExecutor; churchId: string }) {
  const rows = await options.db
    .select({ id: collectionTable.id })
    .from(collectionTable)
    .where(and(eq(collectionTable.churchId, options.churchId), eq(collectionTable.isPublic, true)));
  return rows.map((row) => row.id);
}

async function readPreferences(options: { db: DbExecutor; churchId: string; userId: string }) {
  const { db, churchId, userId } = options;
  const [settings] = await db
    .select()
    .from(preference)
    .where(and(eq(preference.churchId, churchId), eq(preference.userId, userId)));

  return settings?.preferences ?? defaultPreferences;
}

/**
 * Reads one consistent snapshot so a concurrent collection edit cannot reference a missing revision.
 * @param options - Database, verified church, signed-in musician and edit permission.
 * @returns The church's arrangements, visible collections and the musician's preferences.
 */
export async function readSongs(
  options: Reader & { db: Database; query?: SongsQuery },
): Promise<SongsSnapshot> {
  const { db, query: input, ...reader } = options;
  const query = songsQuerySchema.parse(input ?? { section: 'library', filters: initialFilters });
  return await db.transaction(
    async (tx) => {
      const preferences = await readPreferences({ db: tx, ...reader });
      if (query.section === 'collections') {
        const { collections } = await readCollections(tx, reader);
        const collection = selectedCollection(collections, query.collection);
        const ids = new Set(collection?.entries.map((item) => item.revisionId));
        const charts = await readCharts(tx, { churchId: reader.churchId, ids: [...ids] });
        return { preferences, collections, charts, arrangements: [], pinnedIds: [] };
      }

      const favorites = preferences.favorites ?? [];
      const filters = await linkedFilters(tx, { ...reader, ...query, favorites });
      const scoped = { ...reader, ...query, filters, favorites };
      const window = await browseWindow(tx, scoped);
      const rows = await currentRows(tx, { ...scoped, ids: window?.ids });
      const page = {
        ...libraryPage({
          ...query,
          filters,
          items: libraryMatches(rows, query.search),
          favorites: new Set(favorites),
        }),
        ...window?.bounds,
      };
      // Every arrangement of the open song, including the ones outside the search, so its
      // rehearsal appearances stay complete.
      const active = page.active?.song;
      const siblings = active
        ? await currentRows(tx, { ...reader, archived: query.archived, ids: [active.songId] })
        : [];
      const arrangements = siblings.map(({ chart: _chart, ...row }) => row);
      const visible = await readCollections(tx, {
        ...reader,
        arrangementIds: arrangements.map((row) => row.id),
      });
      const charts = await readCharts(tx, {
        churchId: reader.churchId,
        ids: active ? [active.revisionId] : [],
      });
      return { preferences, page, arrangements, charts, ...visible };
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  );
}

type Musician = { db: DbExecutor; churchId: string; userId: string };

/**
 * Lists nonempty collections that this musician may import.
 * @param options - Verified musician and church.
 * @returns Visible collections and their current sizes.
 */
export async function readCollectionChoices(options: Musician) {
  return await options.db
    .select({
      id: collectionTable.id,
      title: collectionTable.title,
      version: collectionTable.version,
      isPublic: collectionTable.isPublic,
      count: sql<number>`count(*)::int`,
    })
    .from(collectionTable)
    .innerJoin(
      entry,
      and(eq(entry.churchId, collectionTable.churchId), eq(entry.collectionId, collectionTable.id)),
    )
    .where(visibleCollections(options))
    .groupBy(collectionTable.churchId, collectionTable.id)
    .orderBy(collectionTable.title);
}

/**
 * Reads the exact visible edition in one statement, including archived entries.
 * @param options - Verified musician, church and requested collection version.
 * @returns Ordered appearances or an empty list for a stale or inaccessible collection.
 */
export async function readCollectionOrder(
  options: Musician & { collectionId: string; version: number },
) {
  return await options.db
    .select({
      revisionId: entry.revisionId,
      title: sql<string>`${revision.fields}->>'title'`,
      key: entry.key,
    })
    .from(collectionTable)
    .innerJoin(
      entry,
      and(eq(entry.churchId, collectionTable.churchId), eq(entry.collectionId, collectionTable.id)),
    )
    .innerJoin(
      revision,
      and(eq(revision.churchId, entry.churchId), eq(revision.id, entry.revisionId)),
    )
    .where(
      and(
        visibleCollections(options),
        eq(collectionTable.id, options.collectionId),
        eq(collectionTable.version, options.version),
      ),
    )
    .orderBy(entry.position);
}

/**
 * Resolves candidate pins from the library without loading chart text.
 * @param options - Verified library scope and requested revision IDs.
 * @returns Visible revision titles and original keys.
 */
export async function readLibraryPins(options: {
  db: DbExecutor;
  churchId: string;
  canEdit: boolean;
  ids: string[];
}) {
  if (!options.ids.length) {
    return [];
  }
  return await options.db
    .select({
      revisionId: revision.id,
      title: sql<string>`${revision.fields}->>'title'`,
      key: versionSummary.key,
    })
    .from(revision)
    .innerJoin(arrangement, arrangementJoin)
    .innerJoin(song, songJoin)
    .where(
      and(
        eq(revision.churchId, options.churchId),
        inArray(revision.id, options.ids),
        options.canEdit ? undefined : eq(song.archived, false),
      ),
    );
}

/**
 * Loads exact pins from a server-authorized service order, never a client selection.
 * @param options - Verified musician and revision IDs from a stored order.
 * @returns Distinct charts and personal display settings.
 */
export async function readPinnedMusic(options: Musician & { revisionIds: string[] }) {
  const charts = await readCharts(options.db, {
    churchId: options.churchId,
    ids: [...new Set(options.revisionIds)],
  });
  return { charts, preferences: await readPreferences(options) };
}

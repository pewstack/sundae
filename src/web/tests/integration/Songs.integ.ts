import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { expect, test } from '@playwright/test';
import {
  findChurchAccess,
  readChurchApps,
  setChurchMemberRole,
  setChurchMembership,
  upsertChurchRole,
} from '@sundae/app-churches/queries';
import { permissionsForChurchRole } from '@sundae/app-churches/roles';
import type {
  CollectionEdit,
  LibraryCriteria,
  UsageEdit,
  UsageQuery,
  PreferenceEdit,
  SongEdit,
  SongLookup,
  SongsChange,
  SongsQuery,
} from '@sundae/app-songs/contracts';
import { songsApp } from '@sundae/app-songs/definition';
import { songsLibraryAccess } from '@sundae/app-songs/permissions';
import {
  canReadChart,
  canReadSongFile,
  changeSongAttachment,
  changeSongs,
  exportUsage,
  lookupSong,
  readDownloadManifest,
  saveAnnotation,
  syncSession,
  readPublicCollectionIds,
  readSongs,
} from '@sundae/app-songs/queries';
import { createDbConnection } from '@sundae/libs/db';
import { createLogger } from '@sundae/libs/logger';
import { resolveEnabledApps } from '@sundae/libs/registry';
import { createFileStorage } from '@sundae/libs/storage';
import { initializeSongs } from './SongsFixture';

const library = {
  section: 'library',
  filters: { tab: 'all_songs', descending: false, page: 0 },
} as const;
const north = { userId: 'editor', churchId: 'north', canEdit: true };
const south = { ...north, churchId: 'south' };
const reader = { ...north, userId: 'reader', canEdit: false };
const musician = { ...north, userId: 'musician' };
const song: SongEdit = {
  id: crypto.randomUUID(),
  songId: crypto.randomUUID(),
  version: 0,
  title: 'Light',
  writer: 'Jo',
  credits: 'Original',
  source: 'Notebook',
  artist: 'Jo and Sam',
  language: 'fr',
  chart: '{custom: original}\r\n[D]Lu[A]mière  \n',
  key: 'D',
  tempo: 86,
  meter: '6/8',
  arrangement: 'Acoustic',
};

// The dashboard server has its own single-connection test database. Use an isolated
// PostgreSQL socket so these tests can reset and restore the whole deployment safely.
async function openStore(backup?: Blob) {
  // The songs migration creates pg_trgm, which PGlite only offers when it is loaded here.
  const data = await PGlite.create({ loadDataDir: backup, extensions: { pg_trgm } });
  if (!backup) {
    await initializeSongs(async (sql) => await data.exec(sql));
  }
  const server = new PGLiteSocketServer({ db: data, port: 0 });
  await server.start();
  const db = createDbConnection({
    connectionString: `postgresql://postgres:postgres@${server.getServerConn()}/postgres`,
    maxConnections: 1,
  });
  return {
    db,
    read: async (scope = north, query?: SongsQuery) => await readSongs({ db, ...scope, query }),
    lookup: async (query: SongLookup, scope = north) => await lookupSong({ db, ...scope, query }),
    seed: async (statement: string) => await data.exec(statement),
    sync: async (request: unknown, scope = north) => {
      const church = await findChurchAccess({ db, ...scope });
      const enabledIds = await readChurchApps({ db, churchId: scope.churchId });
      const apps = resolveEnabledApps({ catalog: { apps: [songsApp] }, enabledIds });
      const access = church && songsLibraryAccess(permissionsForChurchRole({ ...church, apps }));
      if (!access) {
        throw new Error('Missing Songs access');
      }
      return await syncSession({ db, ...scope, apps, canEdit: access.canEdit, request });
    },
    verify: async (chart: unknown, scope = reader) => await canReadChart({ db, ...scope, chart }),
    save: async (change: SongsChange, scope = north) => await changeSongs({ db, ...scope, change }),
    dump: async () => await data.dumpDataDir(),
    close: async () => {
      await db.$client.end();
      await server.stop();
      await data.close();
    },
  };
}

function occurrence(revisionId: string): UsageEdit {
  return {
    revisionId,
    id: crypto.randomUUID(),
    version: 0,
    date: '2025-01-26',
    key: 'E',
    printed: 2,
    projected: 1,
    recorded: 0,
    translated: 1,
    source: song.source,
    credits: song.credits,
    ccli: '54321',
  };
}

function rehearsal(revisionId: string): CollectionEdit {
  return {
    id: crypto.randomUUID(),
    version: 0,
    title: 'Friday',
    isPublic: false,
    entries: [
      { id: crypto.randomUUID(), revisionId, key: 'A' },
      { id: crypto.randomUUID(), revisionId, key: 'D' },
    ],
  };
}

test.describe('Songs store', () => {
  let store: Awaited<ReturnType<typeof openStore>>;
  test.beforeEach(async () => {
    store = await openStore();
  });
  test.afterEach(async () => {
    await store.close();
  });

  test('combines arrangement filters with private saved searches and actual last use', async () => {
    const tagged = {
      ...song,
      chart: `{ccli: 000123}\n{tags: Calm, Evening}\n{meta keywords: Hymn}\n${song.chart}`,
    };
    expect(await store.save({ type: 'publish', song: tagged })).toBe('ok');
    const other = {
      ...song,
      version: 1,
      id: crypto.randomUUID(),
      arrangement: 'Choir',
      tempo: 120,
    };
    expect(await store.save({ type: 'publish', song: other })).toBe('ok');
    const filters = {
      ...library.filters,
      tab: 'favorites',
      key: 'D',
      criteria: {
        tags: 'calm, HYMN',
        minTempo: 85,
        maxTempo: 86,
        meter: '6/8',
        artist: 'sam',
        language: 'FR',
        never: true,
      },
    } as const;
    const search = 'lumiere';
    const query = { ...library, filters, search };
    const before = await store.read(reader, query);
    expect(before.page?.count).toBe(0);
    await store.save(
      { type: 'preferences', edit: { setting: 'favorite', songId: song.songId, value: true } },
      reader,
    );
    const value = { name: 'Evening', search, filters, archived: false };
    await store.save({ type: 'preferences', edit: { setting: 'search', value } }, reader);
    const found = await store.read(reader, query);
    expect(found.preferences.searches).toEqual([value]);
    expect(found.charts[0]?.ccli).toBe('000123');
    const editor = await store.read();
    const elsewhere = await store.read({ ...reader, churchId: south.churchId });
    expect(editor.preferences.searches).toBeUndefined();
    expect(elsewhere.preferences.searches).toBeUndefined();
    expect(found.page?.count).toBe(1);
    expect(found.page?.arrangements[song.songId]).toMatchObject([{ id: song.id }]);
    expect(found.arrangements).toHaveLength(2);
    const second = found.arrangements.find((row) => row.id === other.id);
    if (!second) {
      throw new Error('Missing choir arrangement');
    }
    const match = async (criteria: LibraryCriteria) => {
      const result = await store.read(reader, { ...query, filters: { ...filters, criteria } });
      return result.page?.count;
    };
    expect(await match({ tags: 'cal' })).toBe(0);
    expect(await match({ tags: 'Calm', minTempo: 100 })).toBe(0);
    expect(await match({ meter: '4/4' })).toBe(0);
    expect(await match({ artist: 'else' })).toBe(0);
    expect(await match({ language: 'en' })).toBe(0);
    await store.save({ type: 'collection', collection: rehearsal(second.revisionId) });
    expect(await match(filters.criteria)).toBe(1);
    const entry = occurrence(second.revisionId);
    expect(await store.save({ type: 'usage', entry })).toBe('ok');
    expect(await match(filters.criteria)).toBe(0);
    expect(await match({ tags: 'calm', from: entry.date, to: entry.date })).toBe(1);
    expect(await match({ from: entry.date })).toBe(1);
    expect(await match({ to: entry.date })).toBe(1);
    expect(await match({ to: '2025-01-01' })).toBe(0);
    expect(await match({ from: '2025-01-01', to: '2025-01-02' })).toBe(0);
    const linked = await store.read(reader, { ...query, song: song.id });
    expect(linked.page?.active?.id).toBe(song.id);
    expect(linked.page?.filters.criteria).toBeUndefined();
    await store.save(
      { type: 'preferences', edit: { setting: 'removeSearch', name: value.name } },
      reader,
    );
    const removed = await store.read(reader);
    expect(removed.preferences.searches).toEqual([]);
  });

  test('corrects actual usage and exports revision credits across an inclusive date range', async () => {
    expect(await store.save({ type: 'publish', song: { ...song, ccli: '54321' } })).toBe('ok');
    const {
      charts: [chart],
    } = await store.read();
    if (!chart) {
      throw new Error('Missing publication');
    }
    const entry = occurrence(chart.revisionId);
    const report = async (query: UsageQuery, scope = north) =>
      await store.lookup({ type: 'usage', page: 0, query }, scope);
    expect(await store.save({ type: 'usage', entry }, reader)).toBe('unavailable');
    expect(await store.save({ type: 'usage', entry }, south)).toBe('invalid');
    expect(await store.save({ type: 'usage', entry })).toBe('ok');
    expect(await store.save({ type: 'usage', entry })).toBe('conflict');
    const update = { ...entry, version: 1, printed: 10, date: '2025-02-02', key: 'A' } as const;
    expect(await store.save({ type: 'usage', entry: update })).toBe('ok');
    expect(await store.save({ type: 'usage', entry: update })).toBe('conflict');
    expect(await store.save({ type: 'usage', entry: occurrence(chart.revisionId) })).toBe('ok');
    expect(
      await store.save({
        type: 'publish',
        song: { ...song, version: 1, writer: 'New', title: 'Edited', ccli: '99' },
      }),
    ).toBe('ok');
    expect(await report({}, south)).toMatchObject({ report: { entries: [] } });
    expect(await report({}, reader)).toEqual({ type: 'usage', report: null });
    expect(await report({ songId: song.songId, arrangementId: song.id }, reader)).toMatchObject({
      report: { totals: { uses: 2, printed: 12, projected: 2, recorded: 0, translated: 2 } },
    });
    const query = { from: update.date, to: update.date };
    expect(await report(query)).toMatchObject({
      report: {
        entries: [{ ...update, version: 2, title: song.title, writer: song.writer }],
        totals: { uses: 1, printed: 10 },
      },
    });
    await store.save({ type: 'archive', songId: song.songId, version: 2, archived: true });
    expect(await report({ songId: song.songId }, reader)).toMatchObject({
      report: { entries: [] },
    });
    const directory = await mkdtemp(path.join(tmpdir(), 'sundae-usage-'));
    const storage = createFileStorage({ directory });
    const runtime = { db: store.db, logger: await createLogger({ level: 'error' }), storage };
    const options = { ...north, runtime, organizationId: 'org', query };
    try {
      expect(await exportUsage({ ...options, canEdit: false })).toBeNull();
      expect(await exportUsage({ ...options, query: { from: 'invalid' } })).toBeNull();
      const key = await exportUsage(options);
      expect(key).toMatch(/^org\/org\/church\/north\/song-report\/.+\.csv$/u);
      const file = await storage.get(key ?? '');
      expect(file?.contentType).toContain('text/csv');
      const csv = await new Response(file?.body).text();
      expect(csv).toContain('"2025-02-02","Light","Acoustic","1","A","Jo"');
      expect(csv).toContain('"54321","Original","Notebook","10","1","0","1"');
      expect(csv).not.toContain(entry.date);
      expect(await exportUsage(options)).toBe(key);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
    const remove = { type: 'removeUsage', id: entry.id, version: 2 } as const;
    expect(await store.save(remove, reader)).toBe('unavailable');
    expect(await store.save({ ...remove, version: 1 })).toBe('conflict');
    expect(await store.save(remove)).toBe('ok');
    expect(await report(query)).toMatchObject({ report: { entries: [] } });
  });

  test('totals actual usage across every page of the reporting period', async () => {
    expect(await store.save({ type: 'publish', song })).toBe('ok');
    await store.seed(`
      INSERT INTO song_usage (church_id, id, revision_id, date, key, printed, projected,
        recorded, translated, source, credits, ccli)
      SELECT church_id, gen_random_uuid(), id, date '2025-02-01' + n, 'A', 5, 2, 1, 0, '', '', ''
        FROM song_revision CROSS JOIN generate_series(0, 20) n;
    `);
    const query = { from: '2025-02-02', to: '2025-02-20' };
    const last = await store.lookup({ type: 'usage', page: 1, query });
    expect(last).toMatchObject({
      report: {
        page: 1,
        entries: [{ date: query.from }],
        totals: { uses: 19, printed: 95, projected: 38, recorded: 19, translated: 0 },
      },
    });
    await store.seed("DELETE FROM song_usage WHERE date = '2025-02-02'");
    const refreshed = await store.lookup({ type: 'usage', page: 1, query });
    expect(refreshed).toMatchObject({
      report: {
        page: 0,
        totals: { uses: 18, printed: 90, projected: 36, recorded: 18, translated: 0 },
      },
    });
    expect(refreshed.type === 'usage' && refreshed.report?.entries).toHaveLength(18);

    const empty = await store.lookup({
      type: 'usage',
      page: 1,
      query: { ...query, to: query.from },
    });
    expect(empty).toMatchObject({
      report: {
        page: 0,
        entries: [],
        totals: { uses: 0, printed: 0, projected: 0, recorded: 0, translated: 0 },
      },
    });
  });

  test('guards live cues by leader, collection version and session lifetime', async () => {
    const { sync } = store;
    expect(await store.save({ type: 'publish', song })).toBe('ok');
    const {
      charts: [chart],
    } = await store.read();
    if (!chart) {
      throw new Error('Missing publication');
    }
    const collection = rehearsal(chart.revisionId);
    const [first, second] = collection.entries;
    if (!first || !second) {
      throw new Error('Missing repeats');
    }
    second.sequence = [0, 0, 0];
    const target = { collectionId: collection.id, version: 2 };
    const start = { ...target, type: 'start', position: { id: first.id } };
    expect(await store.save({ type: 'collection', collection })).toBe('ok');
    expect(await sync({ ...start, version: 1 })).toEqual({ status: 'unavailable' });
    const shared = { ...collection, isPublic: true, version: 1 };
    expect(await store.save({ type: 'collection', collection: shared })).toBe('ok');
    expect(await sync(start, reader)).toEqual({ status: 'denied' });
    expect(await sync(start, south)).toEqual({ status: 'unavailable' });
    expect(await sync({ ...start, position: { id: crypto.randomUUID() } })).toEqual({
      status: 'invalid',
    });
    const live = await sync(start);
    if (live.status !== 'live') {
      throw new Error('Missing session');
    }
    const { sessionId } = live;
    expect(await sync(start, musician)).toEqual({ status: 'busy' });
    const read = { ...target, type: 'read', sessionId };
    const end = { ...target, type: 'end', sessionId };
    const position = { id: second.id, occurrence: 2 };
    const cue = { ...target, type: 'cue', sessionId, serial: 2, position };
    expect(await sync(cue, musician)).toEqual({ status: 'denied' });
    expect(await sync(end, musician)).toEqual({ status: 'denied' });
    expect(await sync({ ...cue, position: { ...position, occurrence: 3 } })).toEqual({
      status: 'invalid',
    });
    expect(await sync({ ...cue, position: { ...position, capo: 5 } })).toEqual({
      status: 'invalid',
    });
    expect(await sync(cue)).toEqual({ ...live, position });
    expect(await sync({ ...cue, serial: 1, position: start.position })).toEqual({
      status: 'stale',
    });
    expect(await sync(read, reader)).toEqual({ ...live, position });
    await store.seed("UPDATE song_session SET expires_at = now() - interval '1 minute'");
    expect(await sync(read, reader)).toEqual({ status: 'ended' });
    expect(await sync({ ...cue, serial: 3 })).toEqual({ status: 'ended' });
    expect(await sync(start, musician)).toMatchObject({ status: 'live' });
    expect(await sync(end)).toEqual({ status: 'ended' });
    expect(await sync(read, reader)).toEqual({ status: 'ended' });
    expect(await sync({ ...target, type: 'read' }, reader)).toMatchObject({ status: 'live' });
    expect(await store.save({ type: 'collection', collection: { ...shared, version: 2 } })).toBe(
      'ok',
    );
    expect(await sync(read, reader)).toEqual({ status: 'stale' });
    expect(await sync(start)).toEqual({ status: 'stale' });
    expect(await sync({ ...start, version: 3 })).toMatchObject({ status: 'live' });
    expect(
      await store.save({ type: 'collection', collection: { ...collection, version: 3 } }),
    ).toBe('ok');
    expect(await sync({ ...read, version: 3 }, reader)).toEqual({ status: 'unavailable' });
  });

  async function expectSessionReleased(revokeWrite: () => Promise<void>) {
    expect(await store.save({ type: 'publish', song })).toBe('ok');
    const {
      charts: [chart],
    } = await store.read();
    if (!chart) {
      throw new Error('Missing publication');
    }
    const collection = { ...rehearsal(chart.revisionId), isPublic: true };
    expect(await store.save({ type: 'collection', collection })).toBe('ok');
    const target = { collectionId: collection.id, version: 1 };
    const start = { ...target, type: 'start', position: { id: collection.entries[0]?.id } };
    const read = { ...target, type: 'read' };
    const live = await store.sync(start, musician);
    expect(live.status).toBe('live');
    expect(await store.sync(read, reader)).toEqual(live);

    await revokeWrite();

    expect(await store.sync(read, reader)).toEqual({ status: 'ended' });
    expect(await store.sync(start, musician)).toEqual({ status: 'denied' });
    const replacement = await store.sync(start, north);
    expect(replacement.status).toBe('live');
    expect(replacement).not.toEqual(live);
    expect(await store.sync(read, reader)).toEqual(replacement);
  }

  test('releases a live session immediately after leader demotion', async () => {
    await expectSessionReleased(async () => {
      await setChurchMemberRole({
        db: store.db,
        churchId: musician.churchId,
        organizationId: 'org',
        memberId: 'three',
        role: 'member',
      });
    });
  });

  test('releases a live session when the leader’s role loses Songs write access', async () => {
    await expectSessionReleased(async () => {
      await upsertChurchRole({
        db: store.db,
        churchId: musician.churchId,
        name: 'editor',
        permissions: { 'songs.library': ['read'] },
      });
    });
  });

  test('isolates private annotations by reader, church, revision and accessible pin', async () => {
    const save = async (edit: unknown, scope = reader) =>
      await saveAnnotation({ db: store.db, ...scope, edit });
    expect(await store.save({ type: 'publish', song })).toBe('ok');
    expect(await store.save({ type: 'publish', song }, south)).toBe('ok');
    await store.seed(`
      UPDATE song_revision SET id = (SELECT id FROM song_revision WHERE church_id = 'north')
      WHERE church_id = 'south';
    `);
    const {
      charts: [original],
    } = await store.read();
    if (!original) {
      throw new Error('Missing publication');
    }
    const { revisionId } = original;
    const mark = { kind: 'note', section: 0, text: 'Wait two beats', color: 'red' };
    const edit = {
      id: crypto.randomUUID(),
      token: crypto.randomUUID(),
      previous: null,
      chart: { revisionId },
      mark,
    };
    expect(await save({ ...edit, mark: { ...mark, section: 1 } })).toBe('invalid');
    expect(await save(edit)).toBe('ok');
    expect(await save(edit)).toBe('ok');
    expect(await store.read(reader)).toMatchObject({
      annotations: [{ id: edit.id, token: edit.token, revisionId, mark }],
    });
    expect(await store.read()).toMatchObject({ annotations: [] });
    expect(await store.read({ ...reader, churchId: south.churchId })).toMatchObject({
      annotations: [],
    });
    const update = {
      ...edit,
      previous: edit.token,
      token: crypto.randomUUID(),
      mark: { ...mark, text: 'Stop' },
    };
    expect(await save(update, north)).toBe('conflict');
    expect(await save(update)).toBe('ok');
    expect(await save({ ...update, token: crypto.randomUUID() })).toBe('conflict');
    expect(await store.save({ type: 'publish', song: { ...song, version: 1 } })).toBe('ok');
    expect(await store.read(reader)).toMatchObject({ annotations: [] });
    expect(await store.lookup({ type: 'revision', revisionId }, reader)).toMatchObject({
      annotations: [{ mark: update.mark }],
    });
    const collection = { ...rehearsal(revisionId), isPublic: true };
    expect(await store.save({ type: 'collection', collection })).toBe('ok');
    const query = { section: 'collections', collection: collection.id } as const;
    expect(await store.read(reader, query)).toMatchObject({ annotations: [{ mark: update.mark }] });
    expect(await store.read(north, query)).toMatchObject({ annotations: [] });
    const manifest = await readDownloadManifest({
      ...reader,
      db: store.db,
      collectionId: collection.id,
    });
    expect(manifest?.annotationTokens).toEqual([update.token]);
    expect(JSON.stringify(manifest)).not.toContain('Stop');
    const remove = { ...edit, token: crypto.randomUUID(), previous: update.token, mark: null };
    expect(
      await store.save({ type: 'archive', songId: song.songId, archived: true, version: 2 }),
    ).toBe('ok');
    expect(await save(remove)).toBe('unavailable');
    const pin = { collectionId: collection.id, entryId: collection.entries[0]?.id };
    expect(await save({ ...remove, chart: { revisionId, pin } })).toBe('ok');
    expect(await store.read(reader, query)).toMatchObject({ annotations: [] });
    expect(
      await store.save({
        type: 'collection',
        collection: { ...collection, isPublic: false, version: 1 },
      }),
    ).toBe('ok');
    expect(await save({ ...edit, chart: { revisionId, pin } })).toBe('unavailable');
  });

  test('resolves offline edits against the original publication after a collection change', async () => {
    expect(await store.save({ type: 'publish', song })).toBe('ok');
    const {
      charts: [original],
    } = await store.read();
    if (!original) {
      throw new Error('Missing publication');
    }
    const { revisionId } = original;
    const collection = { ...rehearsal(revisionId), isPublic: true };
    expect(await store.save({ type: 'collection', collection })).toBe('ok');
    const pdf = crypto.randomUUID();
    await store.seed(`
      INSERT INTO song_attachment (church_id, id, revision_id, name, source)
        VALUES ('north', '${pdf}', '${revisionId}', 'Part', '{"kind":"pdf"}');
    `);
    const collectionId = collection.id;
    const check = async () =>
      await readDownloadManifest({
        ...reader,
        db: store.db,
        collectionId,
        pendingRevisions: [revisionId],
      });
    const entryId = crypto.randomUUID();
    const entry = { id: entryId, revisionId, key: song.key };
    const replace = async (version: number, id: string) =>
      await store.save({
        type: 'collection',
        collection: { ...collection, version, entries: [{ ...entry, revisionId: id }] },
      });
    expect(await replace(1, revisionId)).toBe('ok');
    expect(await check()).toMatchObject({
      annotationTargets: [{ chart: { revisionId, pin: { collectionId, entryId } }, pdfs: [pdf] }],
    });

    expect(await store.save({ type: 'publish', song: { ...song, version: 1 } })).toBe('ok');
    const {
      charts: [latest],
    } = await store.read();
    if (!latest) {
      throw new Error('Missing new publication');
    }
    expect(await replace(2, latest.revisionId)).toBe('ok');
    const manifest = await check();
    expect(manifest).toMatchObject({
      revisions: [latest.revisionId],
      attachments: [],
      annotationTargets: [{ chart: { revisionId }, pdfs: [pdf] }],
    });
    const edit = {
      chart: manifest?.annotationTargets?.[0]?.chart,
      id: crypto.randomUUID(),
      token: crypto.randomUUID(),
      previous: null,
      mark: { kind: 'note', section: null, text: 'Count in', color: 'blue' },
    };
    expect(await saveAnnotation({ ...reader, db: store.db, edit })).toBe('ok');
    expect(await store.read(reader)).toMatchObject({ annotations: [] });
    expect(await store.lookup({ type: 'revision', revisionId }, reader)).toMatchObject({
      annotations: [{ token: edit.token }],
    });

    await store.seed('DELETE FROM song_attachment');
    expect(await check()).toMatchObject({
      annotationTargets: [{ chart: { revisionId }, pdfs: [] }],
    });
    expect(
      await store.save({ type: 'archive', songId: song.songId, archived: true, version: 2 }),
    ).toBe('ok');
    expect(await check()).toMatchObject({ annotationTargets: [] });
  });

  test('limits PDF marks to their attached revision and removes them with the file', async () => {
    expect(await store.save({ type: 'publish', song })).toBe('ok');
    const {
      charts: [first],
    } = await store.read();
    const attachmentId = crypto.randomUUID();
    await store.seed(`
      INSERT INTO song_attachment (church_id, id, revision_id, name, source)
        SELECT church_id, '${attachmentId}', id, 'Part', '{"kind":"pdf"}' FROM song_revision;
    `);
    expect(await store.save({ type: 'publish', song: { ...song, version: 1 } })).toBe('ok');
    const {
      charts: [latest],
    } = await store.read();
    const edit = {
      id: crypto.randomUUID(),
      token: crypto.randomUUID(),
      previous: null,
      mark: {
        kind: 'highlight',
        attachmentId,
        page: 1,
        color: 'amber',
        points: [
          [0, 0],
          [20, 20],
        ],
      },
    };
    const save = async (revisionId?: string) =>
      await saveAnnotation({ db: store.db, ...reader, edit: { ...edit, chart: { revisionId } } });
    expect(await save(latest?.revisionId)).toBe('invalid');
    expect(await save(first?.revisionId)).toBe('ok');
    await store.seed('DELETE FROM song_attachment');
    const result = await store.seed('SELECT id FROM song_annotation');
    expect(result[0]?.rows).toEqual([]);
  });

  test('keeps uploaded audio and links scoped to one church and published arrangement revision', async () => {
    const directory = await mkdtemp(path.join(tmpdir(), 'sundae-songs-'));
    const storage = createFileStorage({ directory });
    const runtime = { db: store.db, logger: await createLogger({ level: 'error' }), storage };
    const edit = async (change: unknown, scope = north) =>
      await changeSongAttachment({ runtime, organizationId: 'org', ...scope, change });

    try {
      expect(await store.save({ type: 'publish', song })).toBe('ok');
      const {
        charts: [chart],
      } = await store.read();
      if (!chart) {
        throw new Error('Missing chart');
      }
      const { revisionId } = chart;
      const wav = new Uint8Array(48);
      wav.set(new TextEncoder().encode('RIFF(\0\0\0WAVEfmt '));
      wav.set([16, 0, 0, 0, 1, 0, 1, 0, 64, 31, 0, 0, 128, 62, 0, 0, 2, 0, 16, 0], 16);
      wav.set(new TextEncoder().encode('data\u0004'), 36);
      const file = new File([wav], '../take.wav', { type: 'audio/wav' });
      const upload = { type: 'file', name: 'Band take', revisionId, key: 'A', file };
      expect(await edit(upload, reader)).toBe('unavailable');
      expect(await edit(upload, south)).toBe('unavailable');
      expect(await edit({ ...upload, file: new File(['html'], 'bad.wav') })).toBe('invalid');
      expect(await edit(upload)).toBe('ok');
      const link = {
        type: 'link',
        revisionId,
        name: 'Notes',
        key: '',
        url: 'https://example.org/',
      };
      expect(await edit(link)).toBe('ok');
      const attached = await store.read(reader);
      const [recording, notes] = attached.charts[0]?.attachments ?? [];
      if (recording?.source.kind !== 'audio' || !notes) {
        throw new Error('Missing attachments');
      }
      const { objectKey } = recording.source;
      expect(objectKey).toBe(`org/org/church/north/song-file/${recording.id}.wav`);
      expect(recording.source).toMatchObject({ contentType: 'audio/wav', size: wav.length });
      expect(notes).toMatchObject({ key: null, source: { kind: 'link', url: link.url } });
      const fileRead = { db: store.db, ...reader, objectKey, chart: { revisionId } };
      expect(await canReadSongFile(fileRead)).toBe(true);
      expect(await canReadSongFile({ ...fileRead, churchId: south.churchId })).toBe(false);
      const collection = { ...rehearsal(revisionId), isPublic: true };
      expect(await store.save({ type: 'collection', collection })).toBe('ok');
      expect(await store.save({ type: 'publish', song: { ...song, version: 1 } })).toBe('ok');
      const alternate = { ...song, id: crypto.randomUUID(), arrangement: 'Choir', version: 2 };
      expect(await store.save({ type: 'publish', song: alternate })).toBe('ok');
      const {
        charts: [latest],
      } = await store.read(reader, { ...library, song: song.id });
      expect(latest?.attachments).toEqual([]);
      const choir = await store.read(reader, { ...library, song: alternate.id });
      expect(choir.charts[0]?.attachments).toEqual([]);
      expect(
        await canReadSongFile({ ...fileRead, chart: { revisionId: latest?.revisionId } }),
      ).toBe(false);
      const pinned = await store.read(reader, {
        section: 'collections',
        collection: collection.id,
      });
      expect(pinned.charts[0]?.attachments).toEqual([recording, notes]);
      expect(await store.lookup({ type: 'revision', revisionId }, reader)).toMatchObject({
        song: { attachments: [recording, notes] },
      });
      const remove = { type: 'remove', revisionId, id: recording.id };
      expect(await edit(remove, reader)).toBe('unavailable');
      expect(await edit({ ...remove, revisionId: latest?.revisionId })).toBe('invalid');
      const stored = await storage.get(objectKey);
      expect(stored?.size).toBe(wav.length);
      expect(await edit(remove)).toBe('ok');
      expect(await storage.get(objectKey)).toBeUndefined();
      expect(await canReadSongFile(fileRead)).toBe(false);
      expect(await edit({ ...remove, id: notes.id })).toBe('ok');
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  test('keeps a library page and its active chart independent of unpinned history', async () => {
    test.slow();
    await store.seed(`
      INSERT INTO song (church_id, id, title, writer, artist, credits, language, source)
        SELECT 'north', n::text, 'Title ' || lpad(n::text, 4, '0'), 'Jo', '', '', '', ''
        FROM generate_series(1, 1000) n;
      INSERT INTO song_arrangement (church_id, id, song_id, name, revision)
        SELECT 'north', id, id, 'Acoustic', 5 FROM song;
      INSERT INTO song_revision (church_id, id, arrangement_id, revision, fields, search, published_by)
        SELECT 'north', gen_random_uuid(), id, 5, jsonb_build_object(
          'title', title, 'writer', writer, 'artist', '', 'language', '', 'credits', '', 'source', '',
          'arrangement', 'Acoustic', 'key', 'G', 'tempo', 90, 'meter', '4/4',
          'chart', repeat('x', 2048) || CASE WHEN id = '1000' THEN E'\\n[G]Lu[D]mière\\ndans mon cœur' ELSE '' END
        ),
        -- The folded text searchText writes for this chart: credits first, then the lyrics.
        lower(title) || E'\\njo\\n\\n' || repeat('x', 2048)
          || CASE WHEN id = '1000' THEN ' lumiere dans mon coeur' ELSE '' END,
        'Jo' FROM song;
    `);
    const before = await store.read();
    expect(before.page?.count).toBe(1000);
    expect(before.page?.items).toHaveLength(18);
    expect(before.charts).toHaveLength(1);
    expect(JSON.stringify(before.page)).not.toContain('chart');
    expect(JSON.stringify(before).length).toBeLessThan(25_000);
    await store.seed(`
      INSERT INTO song_revision (church_id, id, arrangement_id, revision, fields, search, published_by)
        SELECT 'north', gen_random_uuid(), arrangement_id, n,
          jsonb_set(fields, '{chart}', to_jsonb('Old text ' || repeat('y', 2048))),
          lower(fields->>'title') || E'\\njo\\n\\n' || 'old text ' || repeat('y', 2048), 'Jo'
        FROM song_revision CROSS JOIN generate_series(1, 4) n;
    `);
    expect(await store.read()).toEqual(before);
    const linked = await store.read(reader, { ...library, song: '1000' });
    expect(linked.page).toMatchObject({
      page: 55,
      filters: { page: 55 },
      count: 1000,
      selected: { id: '1000' },
    });
    expect(linked.charts).toMatchObject([{ id: '1000' }]);
    const reversed = await store.read(reader, {
      ...library,
      filters: { ...library.filters, page: 99, descending: true },
    });
    expect(reversed.page).toMatchObject({
      page: 55,
      filters: { page: 55, descending: true },
      start: 990,
      count: 1000,
    });
    expect(reversed.charts).toMatchObject([{ id: '10' }]);
    const search = 'lumiere dans mon coeur';
    const matching = await store.read(reader, { ...library, search });
    expect(matching.page).toMatchObject({
      count: 1,
      items: [{ id: '1000', snippet: expect.stringContaining('Lumière dans mon cœur') }],
    });
    const previous = await store.read(reader, { ...library, search: 'Old text' });
    expect(previous.charts).toEqual([]);
    expect(await store.lookup({ type: 'picker', search, page: 0 })).toMatchObject({
      results: { items: [{ id: '1000' }], hasNext: false },
    });
  });

  test('keeps unrelated rehearsal entries out of library pages and searches', async () => {
    const other = { ...song, id: crypto.randomUUID(), songId: crypto.randomUUID(), title: 'Night' };
    expect(await store.save({ type: 'publish', song })).toBe('ok');
    expect(await store.save({ type: 'publish', song: other })).toBe('ok');
    const before = await store.read();
    await store.seed(`
      INSERT INTO song_collection (church_id, id, owner_id, title)
        SELECT 'north', gen_random_uuid(), 'editor', 'Friday ' || n FROM generate_series(1, 104) n;
      INSERT INTO song_collection_entry (church_id, id, collection_id, revision_id, key, position)
        SELECT 'north', gen_random_uuid(), c.id, r.id, 'D', n
        FROM song_collection c CROSS JOIN song_revision r CROSS JOIN generate_series(0, 9) n
        WHERE r.fields->>'title' = 'Night';
    `);
    const browse = await store.read();
    expect({ ...browse, collections: [] }).toEqual(before);
    expect(browse.collections).toHaveLength(104);
    expect(browse.collections.every((item) => item.entryCount === 10 && !item.entries.length)).toBe(
      true,
    );
    expect(browse.pinnedIds).toEqual([]);
    expect(JSON.stringify(browse).length).toBeLessThan(25_000);
    const searches = await Promise.all([
      store.read(north, { ...library, search: 'Light' }),
      store.read(north, { ...library, search: 'No results' }),
    ]);
    for (const results of searches) {
      expect(results.collections).toEqual(browse.collections);
      expect(results.pinnedIds).toEqual([]);
    }
  });

  test('validates section order against each pin and preserves other appearances', async () => {
    const chart = '# Verse\n[D]Light\n{soc}\n[G]Rise\n{eoc}\n{chorus}';
    expect(await store.save({ type: 'publish', song: { ...song, chart } })).toBe('ok');
    const {
      charts: [published],
    } = await store.read();
    if (!published) {
      throw new Error('Missing published chart');
    }
    const collection = { ...rehearsal(published.revisionId), isPublic: true };
    const [opening, closing] = collection.entries;
    if (!opening || !closing) {
      throw new Error('Missing rehearsal entries');
    }
    const query = { section: 'collections', collection: collection.id } as const;
    const entries = [{ ...opening, sequence: [2, 0, 2] }, closing];
    expect(await store.save({ type: 'collection', collection: { ...collection, entries } })).toBe(
      'ok',
    );
    expect(await store.save({ type: 'publish', song: { ...song, version: 1 } })).toBe('ok');
    const {
      charts: [latest],
    } = await store.read();
    if (!latest) {
      throw new Error('Missing updated chart');
    }
    const update = { type: 'collection', collection: { ...collection, version: 1 } } as const;
    const invalid = [{ ...opening, revisionId: latest.revisionId, sequence: [2, 0] }, closing];
    expect(
      await store.save({
        type: 'collection',
        collection: { ...update.collection, entries: invalid },
      }),
    ).toBe('invalid');
    expect(await store.save(update, reader)).toBe('unavailable');
    const snapshot = await store.read(reader, query);
    expect(snapshot.charts).toHaveLength(1);
    expect(snapshot.charts[0]).toMatchObject({ chart, revisionId: published.revisionId });
    expect(snapshot.collections[0]?.entries).toEqual(entries);
    expect(await store.save(update)).toBe('ok');
    expect(await store.save(update)).toBe('conflict');
    const reset = await store.read(reader, query);
    expect(reset.collections[0]?.version).toBe(2);
    expect(reset.collections[0]?.entries).toStrictEqual(collection.entries);
  });

  test('appends to a shared collection without replacing entries omitted from the library', async () => {
    const other = { ...song, id: crypto.randomUUID(), songId: crypto.randomUUID(), title: 'Night' };
    const band = { ...song, id: crypto.randomUUID(), arrangement: 'Band', version: 1 };
    expect(await store.save({ type: 'publish', song })).toBe('ok');
    expect(await store.save({ type: 'publish', song: other })).toBe('ok');
    expect(await store.save({ type: 'publish', song: band })).toBe('ok');
    const {
      arrangements: [original, sibling],
      page,
    } = await store.read();
    const unrelated = page?.items.find((item) => item.id === other.id);
    if (!original || !sibling || !unrelated) {
      throw new Error('Missing arrangements');
    }
    const repeated = rehearsal(original.revisionId);
    const [opening, repeat] = repeated.entries;
    if (!opening || !repeat) {
      throw new Error('Missing repeated entries');
    }
    const alternate = { ...opening, id: crypto.randomUUID(), revisionId: sibling.revisionId };
    const hidden = rehearsal(unrelated.song.revisionId).entries;
    const entries = [opening, ...hidden, alternate, repeat];
    const collection = { ...repeated, entries, isPublic: true };
    expect(await store.save({ type: 'collection', collection })).toBe('ok');
    expect(
      await store.save({ type: 'publish', song: { ...song, version: 2, chart: '[D]New' } }),
    ).toBe('ok');

    const results = await store.read(musician, { ...library, search: 'New' });
    expect(results.collections).toMatchObject([
      { entryCount: 5, entries: [opening, alternate, repeat] },
    ]);
    expect(results.pinnedIds).toEqual([original.revisionId, sibling.revisionId]);
    const [current] = results.charts;
    if (!current) {
      throw new Error('Missing current chart');
    }
    const append = {
      type: 'appendEntry',
      collectionId: collection.id,
      version: 1,
      revisionId: current.revisionId,
    } as const;
    expect(await store.save(append, reader)).toBe('unavailable');
    expect(await store.save(append, south)).toBe('invalid');
    expect(await store.save({ ...append, revisionId: crypto.randomUUID() })).toBe('invalid');
    expect(await store.save(append, musician)).toBe('ok');
    expect(await store.save(append)).toBe('conflict');
    const full = await store.read(north, { section: 'collections', collection: collection.id });
    const added = { revisionId: current.revisionId, key: current.key };
    expect(full.collections).toMatchObject([
      { ...collection, version: 2, entries: [...entries, added] },
    ]);
    expect(full.charts).toHaveLength(4);
    const updated = await store.read();
    expect(updated.collections).toMatchObject([
      { version: 2, entryCount: 6, entries: [opening, alternate, repeat, added] },
    ]);
  });

  test('rejects appends to private or full collections without changing their version', async () => {
    expect(await store.save({ type: 'publish', song })).toBe('ok');
    const {
      charts: [chart],
    } = await store.read();
    if (!chart) {
      throw new Error('Missing publication');
    }
    const collection = rehearsal(chart.revisionId);
    expect(await store.save({ type: 'collection', collection })).toBe('ok');
    const append = {
      type: 'appendEntry',
      collectionId: collection.id,
      version: 1,
      revisionId: chart.revisionId,
    } as const;
    expect(await store.save(append, musician)).toBe('conflict');
    await store.seed(`
      INSERT INTO song_collection_entry (church_id, id, collection_id, revision_id, key, position)
        SELECT 'north', gen_random_uuid(), c.id, r.id, 'D', n
        FROM song_collection c CROSS JOIN song_revision r CROSS JOIN generate_series(2, 499) n;
    `);
    expect(await store.save(append)).toBe('conflict');
    const updated = await store.read();
    expect(updated.collections).toMatchObject([{ version: 1, entryCount: 500 }]);
  });

  test('isolates charts and sharing when two churches reuse the same record IDs', async () => {
    const other = {
      ...song,
      title: 'Southern light',
      chart: '[D]Southern skies',
    };
    expect(await store.save({ type: 'publish', song })).toBe('ok');
    expect(await store.save({ type: 'publish', song: other }, south)).toBe('ok');
    // Revision IDs are generated by the server, but their uniqueness is scoped to a church.
    await store.seed(`
      UPDATE song_revision SET id = (SELECT id FROM song_revision WHERE church_id = 'north')
      WHERE church_id = 'south';
    `);
    const {
      charts: [published],
    } = await store.read();
    if (!published) {
      throw new Error('Missing publication');
    }
    const collection = rehearsal(published.revisionId);
    const shared = { ...collection, isPublic: true, title: 'Sunday' };
    expect(await store.save({ type: 'collection', collection })).toBe('ok');
    expect(await store.save({ type: 'collection', collection: shared }, south)).toBe('ok');

    const query = {
      section: 'collections',
      collection: collection.id,
    } as const;
    expect(await store.read(reader, query)).toMatchObject({
      collections: [],
      charts: [],
    });
    expect(await store.read(north, query)).toMatchObject({
      collections: [{ ...collection, version: 1 }],
      charts: [{ title: song.title, chart: song.chart }],
    });
    expect(await store.read(south, query)).toMatchObject({
      collections: [{ ...shared, version: 1 }],
      charts: [{ title: other.title, chart: other.chart }],
    });
    expect(await readPublicCollectionIds({ db: store.db, churchId: north.churchId })).toEqual([]);
    expect(await readPublicCollectionIds({ db: store.db, churchId: south.churchId })).toEqual([
      shared.id,
    ]);
    const [opening] = shared.entries;
    if (!opening) {
      throw new Error('Missing opening entry');
    }
    const chart = {
      revisionId: opening.revisionId,
      pin: { collectionId: shared.id, entryId: opening.id },
    };
    expect(await store.verify(chart, reader)).toBe(false);
    expect(await store.verify(chart, { ...reader, churchId: south.churchId })).toBe(true);

    expect(
      await store.save({ type: 'archive', songId: song.songId, version: 1, archived: true }, south),
    ).toBe('ok');
    expect(await store.lookup({ type: 'titles' }, reader)).toEqual({
      type: 'titles',
      titles: [song.title],
    });
    expect(await store.lookup({ type: 'titles' }, south)).toEqual({
      type: 'titles',
      titles: [],
    });
    expect(
      await store.lookup({ type: 'revision', revisionId: published.revisionId }, reader),
    ).toMatchObject({
      song: { chart: song.chart, archived: false, version: 1 },
    });
  });

  test('restricts display settings to one musician in one church', async () => {
    const preferences = { chords: false, large: false, capos: {} };
    const edit = { setting: 'chords', value: false } as const;
    expect(await store.save({ type: 'preferences', edit }, reader)).toEqual({ preferences });
    expect(await store.read(reader)).toMatchObject({
      preferences,
    });
    expect(await store.read(north)).toMatchObject({
      preferences: { chords: true, capos: {} },
    });
    expect(await store.read({ ...reader, churchId: 'south' })).toMatchObject({
      preferences: { chords: true },
    });
    expect(await store.save({ type: 'publish', song }, reader)).toBe('unavailable');
  });

  test('preserves independent preference changes from two devices', async () => {
    const save = async (edit: PreferenceEdit) =>
      await store.save({ type: 'preferences', edit }, reader);
    const second = crypto.randomUUID();
    const favorite = { setting: 'favorite', songId: song.songId, value: true } as const;
    await Promise.all([save(favorite), save({ setting: 'large', value: true })]);
    await save({ setting: 'capo', id: song.id, value: 2 });
    await save({ setting: 'capo', id: second, value: 4 });
    await save({ ...favorite, songId: second });
    const preferences = {
      chords: true,
      large: true,
      capos: { [song.id]: 2, [second]: 4 },
      favorites: [song.songId, second],
    };
    expect(await save(favorite)).toEqual({ preferences });
    await save({ ...favorite, value: false });
    const updated = await store.read(reader);
    expect(updated.preferences).toEqual({ ...preferences, favorites: [second] });
  });

  test('restricts private collections and visibility changes to their owner', async () => {
    const editor = { ...reader, canEdit: true };
    expect(await store.save({ type: 'publish', song })).toBe('ok');
    const {
      charts: [published],
    } = await store.read();
    if (!published) {
      throw new Error('Missing publication');
    }
    const original = rehearsal(published.revisionId);
    expect(await store.save({ type: 'collection', collection: original })).toBe('ok');
    expect(await store.read()).toMatchObject({
      collections: [{ ...original, version: 1, isOwner: true }],
    });
    expect(await store.read(editor)).toMatchObject({ collections: [] });
    const publish = { ...original, version: 1, isPublic: true };
    expect(await store.save({ type: 'collection', collection: publish }, editor)).toBe('conflict');
    expect(await store.save({ type: 'collection', collection: publish })).toBe('ok');
    expect(await store.read(reader)).toMatchObject({
      collections: [{ ...publish, version: 2, isOwner: false }],
    });
    expect(await store.read(south)).toMatchObject({ collections: [] });

    const edit = { ...publish, version: 2, title: 'Sunday' };
    expect(await store.save({ type: 'collection', collection: edit }, reader)).toBe('unavailable');
    expect(await store.save({ type: 'collection', collection: edit }, editor)).toBe('ok');
    const hide = { ...edit, version: 3, isPublic: false };
    expect(await store.save({ type: 'collection', collection: hide }, editor)).toBe('conflict');
    expect(await store.save({ type: 'collection', collection: hide })).toBe('ok');
    expect(await store.read(reader)).toMatchObject({ collections: [] });
    const overwrite = { ...hide, version: 4, entries: [], isOwner: true, ownerId: editor.userId };
    expect(await store.save({ type: 'collection', collection: overwrite }, editor)).toBe(
      'conflict',
    );
    expect(await store.read()).toMatchObject({
      collections: [{ ...hide, version: 4, isOwner: true }],
    });
  });

  test('limits recovery to public collections while their owner is away', async () => {
    const membership = {
      db: store.db,
      organizationId: 'org',
      churchId: 'north',
      memberId: 'three',
    };
    const personal = {
      id: crypto.randomUUID(),
      title: 'Practice',
      isPublic: false,
      entries: [],
      version: 0,
    };
    const shared = { ...personal, id: crypto.randomUUID(), title: 'Friday', isPublic: true };
    expect(await store.save({ type: 'collection', collection: personal }, musician)).toBe('ok');
    expect(await store.save({ type: 'collection', collection: shared }, musician)).toBe('ok');
    const claim = { type: 'claimCollection', collectionId: shared.id, version: 1 } as const;
    expect(await store.read()).toMatchObject({ collections: [{ id: shared.id, canClaim: false }] });
    expect(await store.save(claim)).toBe('conflict');

    await setChurchMembership({ ...membership, assigned: false });
    expect(await store.read()).toMatchObject({ collections: [{ id: shared.id, canClaim: true }] });
    expect(await store.save({ ...claim, collectionId: personal.id })).toBe('conflict');
    expect(await store.save(claim, south)).toBe('conflict');
    expect(await store.save(claim, reader)).toBe('unavailable');
    await setChurchMembership({ ...membership, assigned: true });
    expect(await store.save(claim)).toBe('conflict');
    const returned = await store.read({ ...musician, canEdit: false });
    expect(returned.collections).toContainEqual({
      ...personal,
      entryCount: 0,
      version: 1,
      isOwner: true,
      canClaim: false,
    });

    // A leftover direct membership no longer grants access after leaving the organization.
    await store.db.$client.query("DELETE FROM organization_member WHERE id = 'three'");
    expect(await store.save(claim)).toBe('ok');
    expect(await store.read()).toMatchObject({
      collections: [{ ...shared, version: 2, isOwner: true, canClaim: false }],
    });
    const hide = { ...shared, version: 2, isPublic: false };
    expect(await store.save({ type: 'collection', collection: hide })).toBe('ok');
    expect(await store.read(reader)).toMatchObject({ collections: [] });
  });

  test('preserves rehearsals and seals private collections after account deletion', async () => {
    const admin = { ...reader, canEdit: true };
    const assignRole = async (role: string) =>
      await store.db.$client.query("UPDATE church_member SET role = $1 WHERE id = 'north-reader'", [
        role,
      ]);
    await assignRole('admin');
    expect(await store.save({ type: 'publish', song })).toBe('ok');
    const {
      charts: [published],
    } = await store.read();
    if (!published) {
      throw new Error('Missing publication');
    }
    const personal = rehearsal(published.revisionId);
    const shared = { ...rehearsal(published.revisionId), isPublic: true };
    expect(await store.save({ type: 'collection', collection: personal })).toBe('ok');
    expect(await store.save({ type: 'collection', collection: shared })).toBe('ok');
    const claim = { type: 'claimCollection', collectionId: shared.id, version: 1 } as const;
    // Organization owners belong to every church even without a direct membership.
    expect(await store.save(claim, admin)).toBe('conflict');
    await store.db.$client.query(`DELETE FROM "user" WHERE id = 'editor'`);
    const retained = await store.db.$client.query(
      'SELECT owner_id, is_public FROM song_collection WHERE church_id = $1 AND id = $2',
      [admin.churchId, personal.id],
    );
    expect(retained.rows).toEqual([{ owner_id: null, is_public: false }]);
    expect(await store.read(admin)).toMatchObject({
      collections: [{ ...shared, version: 1, isOwner: false, canClaim: true }],
    });
    expect(await store.read(musician)).toMatchObject({
      collections: [{ ...shared, version: 1, isOwner: false, canClaim: false }],
    });
    expect(await store.save({ ...claim, collectionId: personal.id }, admin)).toBe('conflict');
    const expose = { ...personal, isPublic: true, version: 1 };
    expect(await store.save({ type: 'collection', collection: expose }, admin)).toBe('conflict');
    expect(await store.save(claim, musician)).toBe('conflict');
    const edit = { ...shared, title: 'Sunday', version: 1 };
    expect(await store.save({ type: 'collection', collection: edit }, musician)).toBe('ok');
    expect(await store.save(claim, admin)).toBe('conflict');
    const current = { ...claim, version: 2 };
    await assignRole('editor');
    expect(await store.save(current, admin)).toBe('conflict');
    await assignRole('admin');
    expect(await store.save(current, admin)).toBe('ok');
    expect(await store.read(admin)).toMatchObject({
      collections: [{ ...edit, version: 3, isOwner: true, canClaim: false }],
    });
    expect(await store.read(musician)).toMatchObject({
      collections: [{ ...edit, version: 3, isOwner: false, canClaim: false }],
    });
  });

  test('rejects foreign record references and stale song or collection changes', async () => {
    expect(await store.save({ type: 'publish', song })).toBe('ok');
    const {
      charts: [published],
    } = await store.read(reader);
    if (!published) {
      throw new Error('Missing publication');
    }
    const collection = rehearsal(published.revisionId);
    expect(await store.save({ type: 'collection', collection }, south)).toBe('invalid');
    expect(await store.save({ type: 'collection', collection }, reader)).toBe('unavailable');
    expect(await store.save({ type: 'collection', collection })).toBe('ok');
    const edit = { type: 'publish', song: { ...published, title: 'New title' } } as const;
    const archive = { type: 'archive', songId: song.songId, archived: true, version: 1 } as const;
    expect(await store.save(edit, south)).toBe('conflict');
    expect(await store.save(archive, south)).toBe('conflict');
    expect(await store.save(archive, reader)).toBe('unavailable');
    expect(await store.save(edit)).toBe('ok');
    expect(await store.save(edit)).toBe('conflict');
    expect(await store.save(archive)).toBe('conflict');
    const emptied: SongsChange = {
      type: 'collection',
      collection: { ...collection, version: 1, entries: [] },
    };
    expect(await store.save(emptied, south)).toBe('conflict');
    expect(await store.read(south)).toMatchObject({ charts: [], collections: [] });
    expect(await store.read()).toMatchObject({
      charts: [{ title: 'New title', revision: 2 }],
      pinnedIds: [published.revisionId],
      collections: [{ entries: collection.entries }],
    });
    expect(await store.save(emptied)).toBe('ok');
    expect(
      await store.save({ type: 'collection', collection: { ...collection, version: 1 } }),
    ).toBe('conflict');
    expect(await store.read()).toMatchObject({ collections: [{ version: 2, entries: [] }] });
  });

  test.describe('legacy CCLI numbers', () => {
    const chart = `{ccli: 000123}\n${song.chart}`;
    const band = { ...song, chart, id: crypto.randomUUID(), arrangement: 'Band', version: 1 };
    const query = { ...library, song: band.id };

    test.beforeEach(async () => {
      expect(await store.save({ type: 'publish', song: { ...song, chart } })).toBe('ok');
      expect(await store.save({ type: 'publish', song: band })).toBe('ok');
      await store.seed(`
        UPDATE song SET ccli = '';
        UPDATE song_revision SET fields = fields - 'ccli';
      `);
    });

    test('clears the number on both arrangements and preserves the original revision', async () => {
      const {
        charts: [original],
      } = await store.read(reader, query);
      if (!original) {
        throw new Error('Missing band version');
      }
      expect(original.ccli).toBe('000123');
      expect(await store.save({ type: 'publish', song: { ...song, version: 2, ccli: '' } })).toBe(
        'ok',
      );
      expect(await store.read(reader)).toMatchObject({ charts: [{ id: song.id, ccli: '' }] });
      expect(await store.read(reader, query)).toMatchObject({
        charts: [{ id: band.id, revision: 2, ccli: '', chart }],
      });
      expect(
        await store.lookup({ type: 'revision', revisionId: original.revisionId }, reader),
      ).toMatchObject({ song: { ccli: '000123', chart } });
    });

    test('keeps the sibling revision when only lyrics change', async () => {
      const edit = { ...song, version: 2, ccli: '000123', chart: `${chart}[D]Encore` };
      expect(await store.save({ type: 'publish', song: edit })).toBe('ok');
      expect(await store.read(reader, query)).toMatchObject({
        charts: [{ id: band.id, revision: 1, ccli: '000123' }],
      });
    });
  });

  test('keeps arrangement history and rolls back duplicate names and incompatible keys', async () => {
    expect(await store.save({ type: 'publish', song })).toBe('ok');
    const second = {
      ...song,
      id: crypto.randomUUID(),
      version: 1,
      arrangement: 'Band',
      chart: '[Bm]Light',
      key: 'Bm',
    } as const;
    expect(
      await store.save({ type: 'publish', song: { ...second, arrangement: 'acoustic' } }),
    ).toBe('invalid');
    expect(await store.save({ type: 'publish', song: second })).toBe('ok');
    const {
      arrangements,
      charts: [acoustic],
    } = await store.read();
    const band = arrangements.find((item) => item.id === second.id);
    if (!band || !acoustic) {
      throw new Error('Missing band version');
    }
    expect(await store.save({ type: 'collection', collection: rehearsal(band.revisionId) })).toBe(
      'invalid',
    );
    expect(
      await store.save({ type: 'publish', song: { ...song, credits: 'Updated', version: 2 } }),
    ).toBe('ok');
    expect(await store.read()).toMatchObject({
      charts: [{ id: song.id, version: 3, revision: 2, credits: 'Updated' }],
      collections: [],
    });
    expect(await store.read(north, { ...library, song: second.id })).toMatchObject({
      charts: [{ id: second.id, version: 3, revision: 2, credits: 'Updated', chart: second.chart }],
    });
    expect(await store.lookup({ type: 'versions', songId: song.songId }, reader)).toMatchObject({
      versions: [
        { id: song.id, revision: 2 },
        { id: second.id, revision: 2 },
        { id: song.id, revision: 1 },
        { id: second.id, revision: 1 },
      ],
    });
    const history = await store.lookup(
      { type: 'versions', songId: song.songId, arrangementId: second.id },
      reader,
    );
    expect(history).toMatchObject({
      versions: [
        { id: second.id, revision: 2 },
        { id: second.id, revision: 1 },
      ],
    });
    expect(JSON.stringify(history)).not.toContain('chart');
    const revisions = await Promise.all(
      [acoustic, band].map(
        async (item) =>
          await store.lookup({ type: 'revision', revisionId: item.revisionId }, reader),
      ),
    );
    expect(revisions).toMatchObject([
      { song: { id: song.id, credits: 'Original' } },
      { song: { id: second.id, credits: 'Original' } },
    ]);
    expect(await store.lookup({ type: 'revision', revisionId: band.revisionId }, south)).toEqual({
      type: 'revision',
      song: undefined,
    });
    const archive = { type: 'archive', songId: song.songId, archived: true, version: 3 } as const;
    expect(await store.save(archive)).toBe('ok');
    expect(await store.save({ type: 'publish', song: { ...song, version: 4 } })).toBe('conflict');
    expect(await store.save({ ...archive, archived: false, version: 4 })).toBe('ok');
    const restored = await store.read();
    expect(restored.charts).toMatchObject([{ id: song.id, version: 5, archived: false }]);
    const restoredBand = await store.read(north, { ...library, song: second.id });
    expect(restoredBand.charts).toMatchObject([{ id: second.id, version: 5, archived: false }]);
  });

  test('limits archived charts for readers to revisions pinned in visible collections', async () => {
    expect(await store.save({ type: 'publish', song })).toBe('ok');
    const {
      charts: [first],
    } = await store.read();
    if (!first) {
      throw new Error('Missing publication');
    }
    const collection = rehearsal(first.revisionId);
    expect(await store.save({ type: 'collection', collection })).toBe('ok');
    expect(await store.save({ type: 'publish', song: { ...first, chart: 'New text' } })).toBe('ok');
    expect(
      await store.save({ type: 'archive', songId: song.songId, archived: true, version: 2 }),
    ).toBe('ok');
    const query = { section: 'collections', collection: collection.id } as const;
    expect(await store.read(reader, query)).toMatchObject({ charts: [], collections: [] });
    expect(await store.read(reader, { ...library, archived: true })).toMatchObject({ charts: [] });
    expect(await store.read(north, { ...library, archived: true })).toMatchObject({
      charts: [{ chart: 'New text' }],
    });
    expect(await store.lookup({ type: 'versions', songId: first.songId }, reader)).toMatchObject({
      versions: [],
    });
    expect(await store.lookup({ type: 'revision', revisionId: first.revisionId }, reader)).toEqual({
      type: 'revision',
      song: undefined,
    });
    expect(
      await store.save({
        type: 'collection',
        collection: { ...collection, version: 1, isPublic: true },
      }),
    ).toBe('ok');
    expect(await store.read(reader)).toMatchObject({ charts: [] });
    expect(await store.read(reader, query)).toMatchObject({
      charts: [{ revisionId: first.revisionId, chart: song.chart }],
    });
  });

  test('preserves archived collection parts and rejects entry IDs reused from another collection', async () => {
    expect(await store.save({ type: 'publish', song })).toBe('ok');
    const {
      charts: [published],
    } = await store.read();
    if (!published) {
      throw new Error('Missing publication');
    }
    const original = { ...rehearsal(published.revisionId), isPublic: true };
    expect(await store.save({ type: 'collection', collection: original })).toBe('ok');
    expect(
      await store.save({ type: 'archive', songId: song.songId, archived: true, version: 1 }),
    ).toBe('ok');
    const copy = { ...rehearsal(published.revisionId), title: 'Sunday', isPublic: true };
    expect(await store.save({ type: 'collection', collection: copy })).toBe('ok');
    const corrupted = { ...copy, title: 'Lost changes', entries: original.entries, version: 1 };
    expect(await store.save({ type: 'collection', collection: corrupted })).toBe('conflict');
    const { collections, charts } = await store.read(reader, { section: 'collections' });
    expect(collections).toHaveLength(2);
    const access = { version: 1, isOwner: false, canClaim: false };
    expect(collections).toContainEqual({ ...copy, ...access });
    expect(collections).toContainEqual({ ...original, ...access });
    expect(charts).toMatchObject([
      { archived: true, revisionId: published.revisionId, chart: song.chart },
    ]);
  });

  test('rechecks library history against the current church and archive permissions', async () => {
    expect(await store.save({ type: 'publish', song })).toBe('ok');
    const {
      charts: [first],
    } = await store.read();
    if (!first) {
      throw new Error('Missing publication');
    }
    const chart = { revisionId: first.revisionId };
    expect(await store.save({ type: 'publish', song: { ...first, chart: 'New text' } })).toBe('ok');
    expect(await store.verify(chart)).toBe(true);
    expect(await store.verify(chart, south)).toBe(false);
    expect(await store.verify({ revisionId: crypto.randomUUID() }, north)).toBe(false);
    const incomplete = { ...chart, pin: { collectionId: crypto.randomUUID() } };
    expect(await store.verify(incomplete)).toBe(false);
    expect(
      await store.save({ type: 'archive', songId: song.songId, archived: true, version: 2 }),
    ).toBe('ok');
    expect(await store.verify(chart)).toBe(false);
    expect(await store.verify(chart, north)).toBe(true);
  });

  test('requires the exact pin in a public or owned collection for chart actions', async () => {
    expect(await store.save({ type: 'publish', song })).toBe('ok');
    const {
      charts: [first],
    } = await store.read();
    if (!first) {
      throw new Error('Missing publication');
    }
    const { revisionId } = first;
    const original = rehearsal(revisionId);
    const [opening, repeat] = original.entries;
    if (!opening || !repeat) {
      throw new Error('Missing rehearsal entries');
    }
    const pin = { collectionId: original.id, entryId: opening.id };
    const chart = { revisionId, pin };
    expect(await store.save({ type: 'collection', collection: original })).toBe('ok');
    expect(await store.verify(chart, { ...reader, canEdit: true })).toBe(false);
    expect(await store.verify(chart, { ...north, canEdit: false })).toBe(true);
    expect(await store.save({ type: 'publish', song: { ...first, chart: 'New text' } })).toBe('ok');
    const {
      charts: [latest],
    } = await store.read();
    if (!latest) {
      throw new Error('Missing revised chart');
    }
    const shared = { ...original, version: 1, isPublic: true };
    expect(await store.save({ type: 'collection', collection: shared })).toBe('ok');
    expect(await store.verify(chart)).toBe(true);
    expect(await store.verify(chart, south)).toBe(false);
    const otherPin = { ...pin, collectionId: crypto.randomUUID() };
    expect(await store.verify({ revisionId, pin: otherPin })).toBe(false);

    const updated = { ...opening, revisionId: latest.revisionId };
    expect(
      await store.save({
        type: 'collection',
        collection: { ...shared, version: 2, entries: [updated, repeat] },
      }),
    ).toBe('ok');
    // The repeat still pins v1, but the original entry now points to v2.
    expect(await store.verify(chart)).toBe(false);
    const revised = { pin, revisionId: latest.revisionId };
    expect(await store.verify(revised)).toBe(true);
    expect(
      await store.save({
        type: 'collection',
        collection: { ...shared, version: 3, entries: [repeat] },
      }),
    ).toBe('ok');
    expect(await store.verify(revised, north)).toBe(false);
    expect(await store.verify(chart)).toBe(false);
    expect(await store.verify({ revisionId, pin: { ...pin, entryId: repeat.id } })).toBe(true);
  });

  test('restores pinned revisions and permissions into a fresh database', async () => {
    expect(await store.save({ type: 'publish', song })).toBe('ok');
    const {
      charts: [published],
    } = await store.read();
    if (!published) {
      throw new Error('Missing publication');
    }
    const collection = rehearsal(published.revisionId);
    expect(await store.save({ type: 'collection', collection })).toBe('ok');
    expect(await store.save({ type: 'publish', song: { ...published, chart: 'New text' } })).toBe(
      'ok',
    );
    const backup = await store.dump();
    const restored = await openStore(backup);
    try {
      expect(await restored.read(reader)).toEqual(await store.read(reader));
      expect(await restored.read(north)).toMatchObject({
        collections: [{ entries: collection.entries }],
      });
      expect(await readChurchApps({ db: restored.db, churchId: 'north' })).toEqual(['songs']);
      expect(await findChurchAccess({ db: restored.db, ...reader })).toMatchObject({
        role: 'member',
        grant: { 'songs.library': ['read'] },
      });
      expect(await findChurchAccess({ db: restored.db, ...reader, churchId: 'south' })).toBeNull();
    } finally {
      await restored.close();
    }
  });
});

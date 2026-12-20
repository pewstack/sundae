import { readdir, readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { expect, test } from '@playwright/test';
import { findChurchAccess, readChurchApps } from '@sundae/app-churches/queries';
import type { Setlist, SongEdit, SongsChange } from '@sundae/app-songs/contracts';
import { changeCollection, readCollection } from '@sundae/app-songs/queries';
import { createDbConnection } from '@sundae/libs/db';

const north = { userId: 'editor', churchId: 'north', canEdit: true };
const south = { ...north, churchId: 'south' };
const reader = { ...north, userId: 'reader', canEdit: false };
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

async function initialize(data: PGlite) {
  const folder = new URL('../../../../migrations/', import.meta.url);
  const contents = await readdir(folder);
  const files = contents.filter((file) => file.endsWith('.sql')).toSorted();
  const sources = await Promise.all(
    files.map(async (file) => await readFile(new URL(file, folder), 'utf-8')),
  );
  await data.exec(sources.join('\n'));
  await data.exec(`
    INSERT INTO "user" (id, name, email) VALUES
      ('editor', 'Sam', 'sam@example.com'), ('reader', 'Jo', 'jo@example.com');
    INSERT INTO organization (id, name, slug) VALUES ('org', 'Churches', 'churches');
    INSERT INTO organization_member (id, organization_id, user_id, role) VALUES
      ('one', 'org', 'editor', 'owner'), ('two', 'org', 'reader', 'member');
    INSERT INTO church (id, name, slug, organization_id) VALUES
      ('north', 'North', 'north', 'org'), ('south', 'South', 'south', 'org');
    INSERT INTO church_member (id, church_id, user_id, role) VALUES
      ('north-reader', 'north', 'reader', 'member');
    INSERT INTO church_role (id, church_id, name, permission) VALUES
      ('north-member', 'north', 'member', '{"songs.library":["read"]}');
    INSERT INTO church_app (id, church_id, app_id, enabled) VALUES
      ('songs-north', 'north', 'songs', true), ('songs-south', 'south', 'songs', true);
  `);
}

// The dashboard server has its own single-connection test database. Use an isolated
// PostgreSQL socket so these tests can reset and restore the whole deployment safely.
async function openStore(backup?: Blob) {
  const data = await PGlite.create({ loadDataDir: backup });
  if (!backup) {
    await initialize(data);
  }
  const server = new PGLiteSocketServer({ db: data, port: 0 });
  await server.start();
  const db = createDbConnection({
    connectionString: `postgresql://postgres:postgres@${server.getServerConn()}/postgres`,
    maxConnections: 1,
  });
  return {
    db,
    read: async (scope = north) => await readCollection({ db, ...scope }),
    save: async (change: SongsChange, scope = north) =>
      await changeCollection({ db, ...scope, change }),
    dump: async () => await data.dumpDataDir(),
    close: async () => {
      await db.$client.end();
      await server.stop();
      await data.close();
    },
  };
}

function rehearsal(revisionId: string): Setlist {
  return {
    id: crypto.randomUUID(),
    version: 0,
    title: 'Friday',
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

  test('restricts drafts and display settings to one musician in one church', async () => {
    const draft = { ...song, songId: song.id, title: '' };
    const copy = {
      type: 'copy',
      id: draft.id,
      version: 1,
      title: 'Light',
      songId: crypto.randomUUID(),
      arrangementId: crypto.randomUUID(),
    } as const;
    expect(await store.save({ type: 'draft', song: draft }, reader)).toBe('ok');
    const preferences = { chords: false, large: true, capos: { [draft.id]: 2 } };
    expect(await store.save({ type: 'preferences', preferences }, reader)).toBe('ok');
    expect(await store.read(reader)).toMatchObject({
      drafts: [{ chart: draft.chart }],
      preferences,
    });
    expect(await store.read(north)).toMatchObject({
      drafts: [],
      preferences: { chords: true, capos: {} },
    });
    expect(await store.read({ ...reader, churchId: 'south' })).toMatchObject({
      drafts: [],
      preferences: { chords: true },
    });
    expect(await store.save({ type: 'publish', song }, reader)).toBe('unavailable');
    expect(await store.save(copy, reader)).toBe('unavailable');
    expect(await store.save(copy, north)).toBe('conflict');
    expect(await store.save({ type: 'draft', song: { ...draft, version: 1 } }, north)).toBe(
      'conflict',
    );

    const promoted = { ...reader, canEdit: true };
    expect(await store.save(copy, { ...promoted, churchId: 'south' })).toBe('conflict');
    expect(await store.save(copy, promoted)).toBe('ok');
    const change = {
      type: 'draft',
      song: { ...draft, version: 1, chart: 'Private edit' },
    } as const;
    expect(await store.save(change, reader)).toBe('ok');
    expect(await store.save(change, reader)).toBe('conflict');
    expect(await store.save({ ...copy, songId: crypto.randomUUID() }, promoted)).toBe('conflict');
    expect(await store.read(north)).toMatchObject({
      library: [{ title: 'Light', chart: draft.chart, publishedBy: 'Jo', revision: 1 }],
      drafts: [],
    });
    expect(await store.read(reader)).toMatchObject({ drafts: [{ chart: 'Private edit' }] });
  });

  test('rejects foreign record references and stale song or set changes', async () => {
    expect(await store.save({ type: 'publish', song })).toBe('ok');
    const {
      library: [published],
    } = await store.read(reader);
    if (!published) {
      throw new Error('Missing publication');
    }
    const set = rehearsal(published.revisionId);
    expect(await store.save({ type: 'set', set }, south)).toBe('invalid');
    expect(await store.save({ type: 'set', set }, reader)).toBe('unavailable');
    expect(await store.save({ type: 'set', set })).toBe('ok');
    const edit = { type: 'publish', song: { ...published, title: 'New title' } } as const;
    const archive = { type: 'archive', songId: song.songId, archived: true, version: 1 } as const;
    expect(await store.save(edit, south)).toBe('conflict');
    expect(await store.save(archive, south)).toBe('conflict');
    expect(await store.save(archive, reader)).toBe('unavailable');
    expect(await store.save(edit)).toBe('ok');
    expect(await store.save(edit)).toBe('conflict');
    expect(await store.save(archive)).toBe('conflict');
    const emptied: SongsChange = { type: 'set', set: { ...set, version: 1, entries: [] } };
    expect(await store.save(emptied, south)).toBe('conflict');
    expect(await store.read(south)).toMatchObject({ library: [], history: [], sets: [] });
    expect(await store.read()).toMatchObject({
      library: [{ title: 'New title', revision: 2 }],
      history: [{ title: song.title, revisionId: published.revisionId }],
      sets: [{ entries: set.entries }],
    });
    expect(await store.save(emptied)).toBe('ok');
    expect(await store.save({ type: 'set', set: { ...set, version: 1 } })).toBe('conflict');
    expect(await store.read()).toMatchObject({ sets: [{ version: 2, entries: [] }] });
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
    const { library } = await store.read();
    const band = library.find((item) => item.id === second.id);
    if (!band) {
      throw new Error('Missing band version');
    }
    expect(await store.save({ type: 'set', set: rehearsal(band.revisionId) })).toBe('invalid');
    expect(
      await store.save({ type: 'publish', song: { ...song, credits: 'Updated', version: 2 } }),
    ).toBe('ok');
    expect(await store.read()).toMatchObject({
      library: [
        { id: song.id, version: 3, revision: 2, credits: 'Updated' },
        { id: second.id, version: 3, revision: 2, credits: 'Updated', chart: second.chart },
      ],
      history: [
        { id: song.id, credits: 'Original' },
        { id: second.id, credits: 'Original' },
      ],
      sets: [],
    });
    const archive = { type: 'archive', songId: song.songId, archived: true, version: 3 } as const;
    expect(await store.save(archive)).toBe('ok');
    expect(await store.save({ type: 'publish', song: { ...song, version: 4 } })).toBe('conflict');
    expect(await store.save({ ...archive, archived: false, version: 4 })).toBe('ok');
    const restored = await store.read();
    expect(restored.library).toMatchObject([
      { id: song.id, version: 5, archived: false },
      { id: second.id, version: 5, archived: false },
    ]);
  });

  test('preserves archived set parts and rejects entry IDs reused from another set', async () => {
    expect(await store.save({ type: 'publish', song })).toBe('ok');
    const {
      library: [published],
    } = await store.read();
    if (!published) {
      throw new Error('Missing publication');
    }
    const original = rehearsal(published.revisionId);
    expect(await store.save({ type: 'set', set: original })).toBe('ok');
    expect(
      await store.save({ type: 'archive', songId: song.songId, archived: true, version: 1 }),
    ).toBe('ok');
    const copy = { ...rehearsal(published.revisionId), title: 'Sunday' };
    expect(await store.save({ type: 'set', set: copy })).toBe('ok');
    const corrupted = { ...copy, title: 'Lost changes', entries: original.entries, version: 1 };
    expect(await store.save({ type: 'set', set: corrupted })).toBe('conflict');
    const { sets, library } = await store.read(reader);
    expect(sets).toHaveLength(2);
    expect(sets).toContainEqual({ ...copy, version: 1 });
    expect(sets).toContainEqual({ ...original, version: 1 });
    expect(library).toMatchObject([
      { archived: true, revisionId: published.revisionId, chart: song.chart },
    ]);
  });

  test('restores pinned revisions, drafts and permissions into a fresh database', async () => {
    expect(await store.save({ type: 'publish', song })).toBe('ok');
    const {
      library: [published],
    } = await store.read();
    if (!published) {
      throw new Error('Missing publication');
    }
    const set = rehearsal(published.revisionId);
    expect(await store.save({ type: 'set', set })).toBe('ok');
    expect(await store.save({ type: 'publish', song: { ...published, chart: 'New text' } })).toBe(
      'ok',
    );
    expect(await store.save({ type: 'draft', song: { ...song, songId: song.id } }, reader)).toBe(
      'ok',
    );
    const backup = await store.dump();
    const restored = await openStore(backup);
    try {
      expect(await restored.read(reader)).toEqual(await store.read(reader));
      expect(await restored.read(north)).toMatchObject({
        drafts: [],
        sets: [{ entries: set.entries }],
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

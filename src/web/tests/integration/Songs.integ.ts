import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { expect, test } from '@playwright/test';
import {
  findChurchAccess,
  readChurchApps,
  setChurchMembership,
} from '@sundae/app-churches/queries';
import type {
  CollectionEdit,
  PreferenceEdit,
  SongEdit,
  SongLookup,
  SongsChange,
  SongsGrants,
  SongsQuery,
} from '@sundae/app-songs/contracts';
import {
  canReadChart,
  changeSongs,
  lookupSong,
  readPublicCollectionIds,
  readSongs,
} from '@sundae/app-songs/queries';
import { createDbConnection } from '@sundae/libs/db';
import { initializeSongs } from './SongsFixture';

const library = {
  section: 'library',
  filters: { tab: 'all_songs', descending: false, page: 0 },
} as const;
type Member = { userId: string; churchId: string; grants: SongsGrants };
const north: Member = {
  userId: 'editor',
  churchId: 'north',
  grants: { canEditLibrary: true, sharedCollections: 'write' },
};
const south = { ...north, churchId: 'south' };
const reader: Member = {
  ...north,
  userId: 'reader',
  grants: { canEditLibrary: false, sharedCollections: 'read' },
};
const musician: Member = {
  ...north,
  userId: 'musician',
  grants: { canEditLibrary: false, sharedCollections: 'write' },
};
const libraryOnly: Member = {
  ...reader,
  grants: { canEditLibrary: false, sharedCollections: 'none' },
};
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

function rehearsal(revisionId: string): CollectionEdit {
  return {
    id: crypto.randomUUID(),
    version: 0,
    title: 'Friday',
    isPublic: false,
    isLocked: false,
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
      isPublic: collection.isPublic,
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
      isPublic: collection.isPublic,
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
    expect(await readPublicCollectionIds({ db: store.db, ...north })).toEqual([]);
    expect(await readPublicCollectionIds({ db: store.db, ...south })).toEqual([shared.id]);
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

  test('lets a library reader prepare a private rehearsal without sharing it', async () => {
    expect(await store.save({ type: 'publish', song })).toBe('ok');
    const {
      charts: [chart],
    } = await store.read(libraryOnly);
    if (!chart) {
      throw new Error('Missing publication');
    }
    const collection = rehearsal(chart.revisionId);
    expect(await store.save({ type: 'collection', collection }, libraryOnly)).toBe('ok');
    const append = {
      type: 'appendEntry',
      collectionId: collection.id,
      isPublic: false,
      version: 1,
      revisionId: chart.revisionId,
    } as const;
    expect(await store.save(append, musician)).toBe('conflict');
    expect(await store.save(append, libraryOnly)).toBe('ok');
    const edit = {
      ...collection,
      title: 'Practice',
      version: 2,
      entries: collection.entries.toReversed(),
    };
    expect(await store.save({ type: 'collection', collection: edit }, libraryOnly)).toBe('ok');
    const share = { ...edit, version: 3, isPublic: true };
    expect(await store.save({ type: 'collection', collection: share }, libraryOnly)).toBe(
      'unavailable',
    );
    const query = { section: 'collections', collection: collection.id } as const;
    expect(await store.read(libraryOnly, query)).toMatchObject({
      collections: [{ ...edit, version: 3, isOwner: true }],
      charts: [chart],
    });
    expect(await store.read(north, query)).toMatchObject({ collections: [], charts: [] });
  });

  test('separates library editing from reading, editing and locking a shared rehearsal', async () => {
    const editor: Member = {
      ...reader,
      grants: { canEditLibrary: true, sharedCollections: 'read' },
    };
    expect(await store.save({ type: 'publish', song }, musician)).toBe('unavailable');
    expect(await store.save({ type: 'publish', song }, editor)).toBe('ok');
    const {
      charts: [chart],
    } = await store.read();
    if (!chart) {
      throw new Error('Missing publication');
    }
    const { revisionId } = chart;
    const original = { ...rehearsal(revisionId), isPublic: true };
    const [opening] = original.entries;
    if (!opening) {
      throw new Error('Missing opening entry');
    }
    const save = async (collection: CollectionEdit, member: Member) =>
      await store.save({ type: 'collection', collection }, member);
    expect(await save(original, editor)).toBe('unavailable');
    expect(await save(original, musician)).toBe('ok');
    const query = { section: 'collections', collection: original.id } as const;
    expect(await store.read(libraryOnly, query)).toMatchObject({ collections: [], charts: [] });
    expect(await store.read(libraryOnly)).toMatchObject({ collections: [], pinnedIds: [] });
    expect(await readPublicCollectionIds({ db: store.db, ...libraryOnly })).toEqual([]);
    const pin = { collectionId: original.id, entryId: opening.id };
    expect(await store.verify({ revisionId, pin }, libraryOnly)).toBe(false);
    expect(await store.verify({ revisionId, pin }, editor)).toBe(true);

    const locked = { ...original, version: 1, isLocked: true };
    const append = {
      type: 'appendEntry',
      collectionId: original.id,
      version: 1,
      revisionId,
      isPublic: true,
    } as const;
    expect(await store.save(append, editor)).toBe('unavailable');
    expect(await store.save({ ...append, isPublic: false }, editor)).toBe('conflict');
    expect(await save(locked, editor)).toBe('unavailable');
    expect(await save(locked, north)).toBe('conflict');
    expect(await save(locked, musician)).toBe('ok');
    const overwrite = { ...locked, version: 2, entries: [], isLocked: false };
    expect(await save(overwrite, north)).toBe('conflict');
    expect(await save({ ...overwrite, isPublic: false }, north)).toBe('conflict');
    expect(await store.save({ ...append, version: 2 })).toBe('conflict');
    const formerLeader = { ...musician, grants: reader.grants };
    expect(await save({ ...overwrite, isPublic: false }, formerLeader)).toBe('conflict');
    expect(await store.read(reader, query)).toMatchObject({
      collections: [{ ...locked, version: 2 }],
      charts: [chart],
    });
    expect(await store.save({ ...append, version: 2 }, musician)).toBe('ok');
    expect(await save({ ...overwrite, version: 3 }, musician)).toBe('ok');
    expect(await store.save({ ...append, version: 4 })).toBe('ok');
  });

  test('restricts private collections and visibility changes to their owner', async () => {
    const editor = { ...reader, grants: north.grants };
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
      isLocked: false,
      entries: [],
      version: 0,
    };
    const shared = {
      ...personal,
      id: crypto.randomUUID(),
      title: 'Friday',
      isPublic: true,
      isLocked: true,
    };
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
    const returned = await store.read({ ...musician, grants: reader.grants });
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
    const hide = { ...shared, version: 2, isPublic: false, isLocked: false };
    expect(await store.save({ type: 'collection', collection: hide })).toBe('ok');
    expect(await store.read(reader)).toMatchObject({ collections: [] });
  });

  test('preserves rehearsals and seals private collections after account deletion', async () => {
    const admin = { ...reader, grants: north.grants };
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
    expect(
      await store.save(
        { type: 'collection', collection: { ...collection, isPublic: true } },
        reader,
      ),
    ).toBe('unavailable');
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
    const copy = rehearsal(first.revisionId);
    expect(await store.save({ type: 'collection', collection: copy }, reader)).toBe('invalid');
    const empty = { ...copy, entries: [] };
    expect(await store.save({ type: 'collection', collection: empty }, reader)).toBe('ok');
    expect(
      await store.save(
        {
          type: 'appendEntry',
          collectionId: empty.id,
          isPublic: false,
          version: 1,
          revisionId: first.revisionId,
        },
        reader,
      ),
    ).toBe('invalid');
    expect(await store.read(reader, query)).toMatchObject({
      charts: [],
      collections: [{ ...empty, version: 1 }],
    });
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
    const duplicate = { ...copy, version: 1 };
    expect(await store.save({ type: 'collection', collection: duplicate }, libraryOnly)).toBe(
      'invalid',
    );
    expect(await store.save({ type: 'collection', collection: duplicate }, reader)).toBe('ok');
    expect(
      await store.read(libraryOnly, { section: 'collections', collection: copy.id }),
    ).toMatchObject({
      charts: [{ revisionId: first.revisionId }],
      collections: [{ ...duplicate, version: 2 }],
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
    expect(await store.verify(chart, { ...reader, grants: north.grants })).toBe(false);
    expect(await store.verify(chart, { ...north, grants: reader.grants })).toBe(true);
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
        grant: { 'songs.library': ['read'], 'songs.collections': ['read'] },
      });
      expect(await findChurchAccess({ db: restored.db, ...reader, churchId: 'south' })).toBeNull();
    } finally {
      await restored.close();
    }
  });
});

import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { mock } from 'node:test';
import { expect, test } from '@playwright/test';
import { plannerRights } from '@sundae/app-planner/permissions';
import { readMusicHistory } from '@sundae/app-planner/queries';
import type { Database } from '@sundae/libs/db';
import { buildObjectKey } from '@sundae/libs/storage/keys';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import journal from '../../../../migrations/meta/_journal.json' with { type: 'json' };
import { withPostgres } from './PostgresFixture';

const migrationsFolder = path.resolve(import.meta.dirname, '../../../../migrations');

async function migrateThrough(db: Database, last: 2 | 3 | 4) {
  // Drizzle skips migrations at or before the last deployed timestamp.
  const entries = journal.entries.slice(0, last + 1);
  expect(entries[2]).toMatchObject({ tag: '0002_parallel_kate_bishop', when: 1_797_938_834_610 });

  const folder = test.info().outputPath('main');
  await mkdir(path.join(folder, 'meta'), { recursive: true });
  await writeFile(path.join(folder, 'meta/_journal.json'), JSON.stringify({ ...journal, entries }));
  await Promise.all(
    entries.map(async ({ tag }) => {
      const file = `${tag}.sql`;
      await copyFile(path.join(migrationsFolder, file), path.join(folder, file));
    }),
  );
  await migrate(db, { migrationsFolder: folder });
}

async function migrateTwice(db: Database) {
  const migrateAndReadHistory = async () => {
    await migrate(db, { migrationsFolder });
    const history = await db.$client.query<{ created_at: string }>(
      'SELECT created_at FROM drizzle.__drizzle_migrations ORDER BY id',
    );
    return history.rows;
  };
  const history = await migrateAndReadHistory();
  expect(history).toEqual(journal.entries.map(({ when }) => ({ created_at: String(when) })));
  expect(await migrateAndReadHistory()).toEqual(history);

  const columns = await db.$client.query(`
    SELECT table_name, column_name FROM information_schema.columns
    WHERE table_schema = 'public' AND data_type = 'text'
      AND (table_name, column_name) IN (('church', 'logo'), ('planner_position', 'group_label'))
    ORDER BY table_name
  `);
  expect(columns.rows).toEqual([
    { table_name: 'church', column_name: 'logo' },
    { table_name: 'planner_position', column_name: 'group_label' },
  ]);
  const publication = await db.$client.query("SELECT to_regclass('planner_publication') AS name");
  expect(publication.rows).toEqual([{ name: null }]);
}

async function seedPublishedPlan(db: Database) {
  await db.$client.query(`
    INSERT INTO organization (id, name, slug) VALUES ('org', 'Churches', 'churches');
    INSERT INTO church (id, name, slug, organization_id) VALUES ('north', 'North', 'north', 'org');
    INSERT INTO planner_service_type (church_id, id, name, venue, timezone, time)
      VALUES ('north', 'sunday', 'Sunday', '', 'Europe/Stockholm', '09:00');
    INSERT INTO planner_plan (church_id, id, service_type_id, date, timezone, title, theme,
      scripture, venue, notes, times, version, media, extra_notes)
    VALUES ('north', 'plan', 'sunday', '2026-03-29', 'Europe/Stockholm', 'Saved', '', '', '', '',
      '[{"kind":"service","id":"early","time":"09:00"},
        {"kind":"service","id":"late","time":"12:00","dayOffset":1}]',
      7, '[{"fileId":"pin"}]', '[{"audience":"private","text":"Keep"}]');
    INSERT INTO planner_publication (church_id, id, service_type_id, date, timezone, title, theme,
      scripture, venue, notes, times, service_name, author_id, author, published_at, changes)
    SELECT church_id, id, service_type_id, date, timezone, 'Old', theme, scripture, venue, notes,
      '[{"kind":"service","id":"early","time":"09:00","minutes":60},
        {"kind":"service","id":"late","time":"11:00","dayOffset":1},
        {"kind":"service","id":"removed","time":"13:00"}]',
      'Sunday', 'editor', 'Editor', now(), '[]' FROM planner_plan;
    INSERT INTO planner_completion (church_id, plan_id, service_id, token, songs, author_id, updated_at)
      VALUES ('north', 'plan', 'early', 'token', '[]', 'editor', now());
  `);
}

test.describe('Drizzle migrations', () => {
  test('keeps journal timestamps strictly increasing', () => {
    let previous = 0;
    for (const { when } of journal.entries) {
      expect(when).toBeGreaterThan(previous);
      previous = when;
    }
  });

  test('installs Planner on a fresh database', async () => {
    await withPostgres(migrateTwice);
  });

  test('restores cancellation tracking for databases that ran the original 0003', async () => {
    await withPostgres(async (db) => {
      await migrateThrough(db, 3);
      // The first version of 0003 had the same journal timestamp but omitted this column.
      await db.$client.query('ALTER TABLE planner_plan DROP COLUMN cancellation_version');

      await migrateTwice(db);
      const column = await db.$client.query(`
        SELECT data_type, is_nullable FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'planner_plan'
          AND column_name = 'cancellation_version'
      `);
      expect(column.rows).toEqual([{ data_type: 'integer', is_nullable: 'YES' }]);
    });
  });

  test('flags unshared plans and shared differences without disclosing note text', async () => {
    await withPostgres(async (db) => {
      await migrateThrough(db, 4);
      await seedPublishedPlan(db);
      const review = await readFile(
        new URL('../../../../scripts/planner-upgrade-review.sql', import.meta.url),
        'utf-8',
      );
      await db.$client.query(`
        INSERT INTO planner_plan (church_id, id, service_type_id, date, timezone, title, theme,
          scripture, venue, notes, times)
        SELECT church_id, 'new', service_type_id, date, timezone, title, theme, scripture, venue,
          'Unshared note', times FROM planner_plan;`);
      const result = await db.$client.query(review);
      expect(result.rows).toMatchObject([
        { plan_id: 'new', reasons: ['previously unshared'] },
        { plan_id: 'plan', reasons: ['schedule', 'details', 'attachments'] },
      ]);
      expect(JSON.stringify(result.rows)).not.toMatch(/Keep|Unshared note/u);
      await db.$client.query(`
        UPDATE planner_publication AS pub SET title = p.title, times = p.times, media = p.media
          FROM planner_plan p WHERE pub.id = p.id AND pub.church_id = p.church_id;
        UPDATE planner_plan SET archived = true WHERE id = 'new';`);
      const matched = await db.$client.query(review);
      expect(matched.rows).toEqual([]);
    });
  });

  test('preserves completed starts and closes only obsolete Live runs from 0003', async () => {
    await withPostgres(async (db) => {
      await migrateThrough(db, 3);
      await seedPublishedPlan(db);
      await db.$client.query(`
        INSERT INTO planner_live (church_id, plan_id, service_id, start, revision, run)
        SELECT 'north', 'plan', service, 1000 * extract(epoch FROM instant), 'original',
          jsonb_build_object('status', status, 'index', 0, 'since', 1000, 'token', 'old',
            'publishedAt', 500, 'items', '[{"title":"Frozen","elapsed":100}]'::jsonb)
        FROM (VALUES
          ('early', timestamptz '2026-03-29 07:00Z', 'running'),
          ('late', timestamptz '2026-03-30 09:00Z', 'running'),
          ('removed', timestamptz '2026-03-29 11:00Z', 'paused'),
          ('early', timestamptz '2026-03-28 07:00Z', 'ended')
        ) runs(service, instant, status);
      `);
      const readPlan = async () => {
        const { rows } = await db.$client.query<{ plan: unknown; completion: unknown }>(`
          SELECT to_jsonb(p) AS plan, to_jsonb(c) AS completion FROM planner_plan p
          JOIN planner_completion c ON (p.church_id, p.id) = (c.church_id, c.plan_id)
        `);
        return rows;
      };
      const readRuns = async () => {
        const { rows } = await db.$client.query<{
          service_id: string;
          revision: string;
          run: { since: number; items: { elapsed: number }[] };
        }>('SELECT * FROM planner_live ORDER BY start');
        return rows;
      };
      const originalPlan = await readPlan();
      const originalRuns = await readRuns();
      await migrateTwice(db);
      expect(await readPlan()).toEqual(originalPlan);
      const runs = await readRuns();
      expect(runs.slice(0, 2)).toEqual(originalRuns.slice(0, 2));
      expect(runs.slice(2)).toMatchObject([
        {
          service_id: 'removed',
          revision: expect.not.stringMatching(/^original$/u),
          run: { status: 'ended', items: [{ elapsed: 100 }] },
        },
        {
          service_id: 'late',
          revision: expect.not.stringMatching(/^original$/u),
          run: {
            status: 'ended',
            token: expect.not.stringMatching(/^old$/u),
            items: [{ title: 'Frozen' }],
          },
        },
      ]);
      const moved = runs.at(-1)?.run;
      expect(moved?.items[0]?.elapsed).toBe((moved?.since ?? 0) - 1000 + 100);
      await db.$client.query('DELETE FROM planner_plan');
      const orphans = await db.$client.query(`
        SELECT plan_id FROM planner_live UNION ALL SELECT plan_id FROM planner_completion
      `);
      expect(orphans.rows).toEqual([]);
    });
  });

  test('rolls back an upgrade that would move or orphan a completed service', async () => {
    await withPostgres(async (db) => {
      await migrateThrough(db, 4);
      await seedPublishedPlan(db);
      const conflict = {
        cause: {
          message:
            'Cannot match completed service early to its saved start and duration (church north, plan plan)',
        },
      };
      await db.$client.query("UPDATE planner_plan SET timezone = 'UTC'");
      await expect(migrate(db, { migrationsFolder })).rejects.toMatchObject(conflict);
      await db.$client.query(`
        UPDATE planner_plan SET timezone = 'Europe/Stockholm',
          times = jsonb_set(times, '{0,minutes}', '90')
      `);
      await expect(migrate(db, { migrationsFolder })).rejects.toMatchObject(conflict);
      await db.$client.query('UPDATE planner_plan SET times = times - 0');
      await expect(migrate(db, { migrationsFolder })).rejects.toMatchObject(conflict);
      await db.$client.query(`
        UPDATE planner_plan SET times = (SELECT times FROM planner_publication)
      `);
      await migrateTwice(db);
      const reports = await db.$client.query('SELECT token FROM planner_completion');
      expect(reports.rows).toEqual([{ token: 'token' }]);
    });
  });

  test('migrates effective Planner grants without activating dormant permissions', async () => {
    await withPostgres(async (db) => {
      await migrateThrough(db, 4);
      await seedPublishedPlan(db);
      const unrelated = { 'songs.library': ['read', 'write'], 'counter.value': ['read'] };
      const reader = { 'planner.plans': ['read'], ...unrelated };
      const reporting = {
        'planner.reports': ['write'],
        'planner.history': ['read'],
        'planner.live': ['read', 'write'],
      };
      const management = {
        'planner.creation': ['write'],
        'planner.order': ['write'],
        'planner.privateNotes': ['write'],
        'planner.media': ['write'],
        'planner.templates': ['write'],
        'planner.serviceTypes': ['write'],
        'planner.status': ['write'],
        'planner.scheduling': ['read', 'write'],
        'planner.teams': ['write'],
        'planner.teamAssignments': ['write'],
        'planner.teamRequests': ['write'],
        'planner.positions': ['write'],
        'planner.requests': ['write'],
      };
      const publisher = { ...reader, 'planner.drafts': ['read'], 'planner.publication': ['write'] };
      const editor = { ...publisher, ...management, 'planner.drafts': ['read', 'write'] };
      const roles = {
        reader,
        publisher,
        editor,
        dormant: {
          ...editor,
          ...reporting,
          'planner.drafts': ['write'],
          'planner.plans': ['read', 'write'],
        },
        denied: { ...editor, ...reporting, 'planner.plans': ['write'] },
        malformed: { ...reader, 'planner.drafts': 'read' },
        member: {
          ...publisher,
          'planner.scheduling': ['write'],
          'planner.teams': ['write'],
          'planner.live': ['write'],
        },
      };
      await db.$client.query(
        `INSERT INTO church_role (id, church_id, name, permission)
         SELECT key, 'north', key, value::text FROM jsonb_each($1::jsonb)`,
        [roles],
      );
      await migrateTwice(db);
      const result = await db.$client.query<{ roles: unknown }>(
        'SELECT jsonb_object_agg(name, permission::jsonb) AS roles FROM church_role',
      );
      const archiveReader = { ...reader, 'planner.archives': ['read'] };
      expect(result.rows[0]?.roles).toEqual({
        reader,
        publisher: archiveReader,
        editor: { ...archiveReader, ...management, 'planner.plans': ['read', 'write'] },
        dormant: { ...reader, ...reporting },
        denied: unrelated,
        malformed: roles.malformed,
        member: archiveReader,
      });
    });
  });

  test('retires publication deliveries and keeps cancellation jobs and event keys', async () => {
    await withPostgres(async (db) => {
      await migrateThrough(db, 4);
      await seedPublishedPlan(db);
      await db.$client.query(`
        INSERT INTO "user" (id, name, email) VALUES ('sam', 'Sam', 'sam@example.com');
        UPDATE planner_plan SET cancelled = true, cancellation_version = 7;
        INSERT INTO planner_notice (id, church_id, user_id, membership, event, scope, content) VALUES
          ('old', 'north', 'sam', 'current', 'first', '{"publicationVersion":6}', '{"kind":"publication"}'),
          ('cancel', 'north', 'sam', 'current', 'second', '{"cancellationVersion":7}', '{"kind":"cancellation"}'),
          ('move', 'north', 'sam', 'current', 'third', '{}', '{"kind":"rescheduled"}');
        INSERT INTO planner_outbox (id, notice_id, channel)
          SELECT id, id, 'email' FROM planner_notice;
      `);
      await migrateTwice(db);
      const notices = await db.$client.query(`
        SELECT n.id, n.event, n.scope, o.outcome FROM planner_notice n
        FULL JOIN planner_outbox o ON n.id = o.notice_id ORDER BY n.id
      `);
      expect(notices.rows).toEqual([
        { id: 'cancel', event: 'second', scope: { cancellationVersion: 7 }, outcome: 'queued' },
        { id: 'move', event: 'third', scope: {}, outcome: 'queued' },
      ]);
      const plans = await db.$client.query(
        'SELECT cancelled, cancellation_version FROM planner_plan',
      );
      expect(plans.rows).toEqual([{ cancelled: true, cancellation_version: 7 }]);
    });
  });

  test('backfills saved orders and archived performances and skips staffing updates', async () => {
    await withPostgres(async (db) => {
      await migrateThrough(db, 4);
      await seedPublishedPlan(db);
      await db.$client.query(`
        INSERT INTO song (church_id, id, title, writer, artist, language, credits, source)
          VALUES ('north', 'song', 'Daybreak', '', '', '', '', '');
        INSERT INTO song_arrangement VALUES ('north', 'band', 'song', 'Band', 2);
        INSERT INTO song_revision (church_id, id, arrangement_id, revision, fields, search, published_by)
          VALUES ('north', 'old', 'band', 1, '{}', '', 'Editor'),
                 ('north', 'saved', 'band', 2, '{}', '', 'Editor');
        UPDATE planner_publication SET service_order = '{"items":[{"revisionId":"old"}]}';
        UPDATE planner_completion SET songs = '[
          {"revisionId":"old","skipped":true}, {"revisionId":"old","skipped":false}
        ]';
        UPDATE planner_plan SET archived = true, service_order = '{"items":[
          {"revisionId":"saved"}, {"revisionId":"saved","serviceIds":["early"]}
        ]}';
        INSERT INTO planner_plan (church_id, id, service_type_id, date, timezone, title, theme,
          scripture, venue, notes, times, service_order)
        SELECT church_id, 'new', service_type_id, date, timezone, title, theme, scripture, venue, notes,
          times, '{"items":[{"revisionId":"saved","serviceIds":["late"]}]}' FROM planner_plan;
      `);
      await migrateTwice(db);
      const readIndex = async () => {
        const { rows } = await db.$client.query<Record<string, unknown>>(`
          SELECT plan_id, service_id, performed, ordinal, revision_id, instant, xmin::text
          FROM planner_music_appearance ORDER BY plan_id, service_id, performed, ordinal
        `);
        return rows;
      };
      const backfill = await readIndex();
      const planned = {
        plan_id: 'plan',
        service_id: 'early',
        performed: false,
        revision_id: 'saved',
      };
      expect(backfill).toMatchObject([
        {
          plan_id: 'new',
          service_id: 'late',
          instant: new Date('2026-03-30T10:00:00Z'),
          performed: false,
          revision_id: 'saved',
        },
        { ...planned, ordinal: 0 },
        { ...planned, ordinal: 1 },
        { ...planned, performed: true, ordinal: 1, revision_id: 'old' },
      ]);
      await db.$client.query(`
        UPDATE planner_plan SET version = version + 1, team_calls = '{"team":{}}', times = times
      `);
      expect(await readIndex()).toEqual(backfill);
      await db.$client.query(`
        UPDATE planner_plan SET archived = false, timezone = 'UTC', date = date + 1 WHERE id = 'plan';
        UPDATE planner_plan SET cancelled = true WHERE id = 'new';
      `);
      const restored = await readIndex();
      expect(restored).toHaveLength(4);
      expect(restored.at(-1)).toMatchObject({
        plan_id: 'plan',
        service_id: 'late',
        instant: new Date('2026-03-31T12:00:00Z'),
      });
      await db.$client.query(`UPDATE planner_plan SET service_order = '{"items":[]}'`);
      expect(await readIndex()).toMatchObject([
        { plan_id: 'plan', performed: true, revision_id: 'old' },
      ]);
    });
  });

  test('isolates saved comparisons by church and account', async () => {
    await withPostgres(async (db) => {
      await migrate(db, { migrationsFolder });
      await db.$client.query(`
        INSERT INTO "user" (id, name, email) VALUES
          ('sam', 'Sam', 'sam@example.com'), ('jo', 'Jo', 'jo@example.com');
        INSERT INTO organization (id, name, slug) VALUES ('org', 'Churches', 'churches');
        INSERT INTO church (id, name, slug, organization_id) VALUES
          ('north', 'North', 'north', 'org'), ('south', 'South', 'south', 'org');
        INSERT INTO planner_preset (id, church_id, user_id, membership, name, definition)
          SELECT gen_random_uuid(), c.id, u.id, 'current', 'view/april', '{"type":"view","name":"April"}'
          FROM church c CROSS JOIN "user" u CROSS JOIN generate_series(1, 2)
          ON CONFLICT DO NOTHING;
      `);
      const presets = async () => {
        const result = await db.$client.query<{ church_id: string; user_id: string }>(
          'SELECT church_id, user_id FROM planner_preset ORDER BY church_id, user_id',
        );
        return result.rows;
      };
      expect(await presets()).toHaveLength(4);
      await db.$client.query("DELETE FROM church WHERE id = 'north'");
      expect(await presets()).toEqual([
        { church_id: 'south', user_id: 'jo' },
        { church_id: 'south', user_id: 'sam' },
      ]);
      await db.$client.query(`DELETE FROM "user" WHERE id = 'jo'`);
      expect(await presets()).toEqual([{ church_id: 'south', user_id: 'sam' }]);
    });
  });

  test('preserves church logos and role grants when upgrading from 0002', async () => {
    await withPostgres(async (db) => {
      await migrateThrough(db, 2);
      const logo = buildObjectKey({
        owners: [
          { type: 'org', id: 'org' },
          { type: 'church', id: 'north' },
        ],
        resource: 'logo',
        name: 'north.webp',
      });
      await db.$client.query(
        "INSERT INTO organization (id, name, slug) VALUES ('org', 'Churches', 'churches')",
      );
      await db.$client.query(
        `INSERT INTO church (id, name, slug, organization_id, logo)
         VALUES ('north', 'North', 'north', 'org', $1)`,
        [logo],
      );
      const permission = { 'songs.library': ['read', 'write'] };
      await db.$client.query(
        `INSERT INTO church_role (id, church_id, name, permission)
         VALUES ('editor', 'north', 'editor', $1)`,
        [permission],
      );

      await migrateTwice(db);
      const church = await db.$client.query("SELECT logo FROM church WHERE id = 'north'");
      expect(church.rows).toEqual([{ logo }]);
      const roles = await db.$client.query('SELECT permission::jsonb FROM church_role');
      expect(roles.rows).toEqual([{ permission }]);
    });
  });

  test('cascades populated histories and deliveries only within the deleted tenant', async () => {
    await withPostgres(async (db) => {
      await migrate(db, { migrationsFolder });
      // Reuse every local ID in both churches, including revisions and positions.
      await db.$client.query(`
        INSERT INTO organization (id, name, slug) VALUES ('one', 'One', 'one'), ('two', 'Two', 'two');
        INSERT INTO church (id, name, slug, organization_id) VALUES
          ('north', 'North', 'north', 'one'), ('south', 'South', 'south', 'two');
        INSERT INTO planner_service_type (church_id, id, name, venue, timezone, time)
          SELECT id, 'sunday', 'Sunday', '', 'UTC', '09:00' FROM church;
        INSERT INTO song (church_id, id, title, writer, artist, language, credits, source)
          SELECT id, 'song', 'Daybreak', '', '', '', '', '' FROM church;
        INSERT INTO song_arrangement SELECT id, 'band', 'song', 'Band', 52 FROM church;
        INSERT INTO song_revision (church_id, id, arrangement_id, revision, fields, search, published_by)
          SELECT id, n, 'band', n, '{}', '', 'Editor' FROM church CROSS JOIN generate_series(1, 52) n;
        INSERT INTO planner_plan (church_id, id, service_type_id, date, timezone, title, theme,
                                  scripture, venue, notes, times, service_order)
          SELECT church_id, id, 'sunday', CURRENT_DATE - revision * 7, 'UTC', '', '', '', '', '',
            '[{"kind":"service","id":"early","time":"09:00"}]',
            jsonb_build_object('items', jsonb_build_array(jsonb_build_object('revisionId', id, 'skipped', false)))
          FROM song_revision;
        INSERT INTO planner_completion (church_id, plan_id, service_id, token, songs, author_id, updated_at)
          SELECT church_id, id, 'early', gen_random_uuid(), service_order->'items', 'editor', now()
          FROM planner_plan;
        INSERT INTO planner_position (church_id, plan_id, id, name, request_id)
          SELECT church_id, id, id || '-' || n, 'Piano', gen_random_uuid()
          FROM planner_plan CROSS JOIN generate_series(1, 10) n;
        INSERT INTO planner_delivery (church_id, id, position_id, request_id, reminder, locale, outcome)
          SELECT church_id, gen_random_uuid(), id, request_id, reminder, 'en', 'sent'
          FROM planner_position CROSS JOIN (VALUES (true), (false)) messages(reminder);
      `);
      await migrate(db, { migrationsFolder });
      const indexes = await db.$client.query(`
        SELECT indexdef FROM pg_indexes WHERE schemaname = 'public'
          AND indexname IN ('planner_delivery_position_idx', 'planner_music_revision_idx')
        ORDER BY indexname
      `);
      expect(indexes.rows).toEqual([
        { indexdef: expect.stringContaining('(church_id, position_id)') },
        { indexdef: expect.stringContaining('(church_id, revision_id)') },
      ]);
      const counts = async () => {
        const result = await db.$client.query<{
          church_id: string;
          history: number;
          deliveries: number;
        }>(`
          SELECT church_id, count(*) FILTER (WHERE kind = 'history')::int AS history,
            count(*) FILTER (WHERE kind = 'delivery')::int AS deliveries
          FROM (
            SELECT church_id, 'history' AS kind FROM planner_music_appearance
            UNION ALL SELECT church_id, 'delivery' FROM planner_delivery
          ) records GROUP BY church_id ORDER BY church_id
        `);
        return result.rows;
      };
      const north = { church_id: 'north', history: 104, deliveries: 1040 };
      const south = { ...north, church_id: 'south' };
      expect(await counts()).toEqual([north, south]);
      await db.$client.query("DELETE FROM organization WHERE id = 'one'");
      expect(await counts()).toEqual([south]);
      await db.$client.query("DELETE FROM church WHERE id = 'south'");
      expect(await counts()).toEqual([]);
    });
  });

  test('indexes and pages five years of music using song revisions from 0002', async () => {
    await withPostgres(async (db) => {
      await migrateThrough(db, 2);
      const songId = crypto.randomUUID();
      await db.$client.query(`
        INSERT INTO organization (id, name, slug) VALUES ('org', 'Churches', 'churches');
        INSERT INTO church (id, name, slug, organization_id, timezone)
          VALUES ('north', 'North', 'north', 'org', 'America/New_York');
        INSERT INTO song (church_id, id, title, writer, artist, language, credits, source)
          VALUES ('north', '${songId}', 'Daybreak', '', '', '', '', '');
        INSERT INTO song_arrangement VALUES ('north', 'original', '${songId}', 'Original', 1);
        INSERT INTO song_revision (church_id, id, arrangement_id, revision, fields, search, published_by)
          VALUES ('north', 'revision', 'original', 1, '{"arrangement":"Original"}', '', 'Editor');
      `);
      await migrate(db, { migrationsFolder });
      await db.$client.query(`
        INSERT INTO planner_service_type (church_id, id, name, venue, timezone, time)
          VALUES ('north', 'sunday', 'Sunday', '', 'UTC', '09:00');
        INSERT INTO planner_plan (church_id, id, service_type_id, date, timezone, title, theme, scripture, venue, notes, times, service_order)
          SELECT 'north', n, 'sunday', date '2026-03-29' + n * 7, 'UTC', '', '', '', '', '',
            '[{"kind":"service","id":"early","time":"09:00"}]',
            '{"items":[{"id":"item","revisionId":"revision","key":"G","leader":"Jo"}]}'
          FROM generate_series(-260, 14) n;
        INSERT INTO planner_completion (church_id, plan_id, service_id, token, songs, author_id, updated_at)
          SELECT church_id, id, 'early', 'token', '[{"id":"item","revisionId":"revision","key":"E","leader":"Jo","skipped":false}]', 'editor', now()
          FROM planner_plan WHERE date <= date '2026-03-29';
      `);

      const scope = {
        db,
        churchId: 'north',
        rights: plannerRights({
          'planner.plans': ['read'],
          'planner.history': ['read'],
        }),
        songs: { userId: 'editor', canEdit: false },
        now: new Date('2026-03-30T03:59:00Z'),
      };
      const history = await readMusicHistory(scope);
      expect(history).toMatchObject({
        from: '2025-12-30',
        through: '2026-03-29',
        songs: [
          {
            songId,
            lastPerformed: '2026-03-29',
            lastScheduled: '2026-03-29',
            scheduled: 13,
            performed: 13,
            upcoming: 14,
            rotation: undefined,
          },
        ],
      });
      expect(JSON.stringify(history)).not.toMatch(/leader|serviceId|planId|revisionId/u);

      const details = async (page: number) => {
        const query = { songId, pastPage: page, upcomingPage: page };
        const report = await readMusicHistory({ ...scope, query });
        expect(JSON.stringify(report).length).toBeLessThan(8000);
        const result = report?.songs[0];
        if (!result?.past || !result.coming) {
          throw new Error('Missing music history pages');
        }
        return { ...result, past: result.past, coming: result.coming };
      };
      // Both bounded appearance lists and the totals share a single SQL snapshot.
      const reads = mock.method(db.$client, 'query');
      const first = await details(0);
      reads.mock.restore();
      const queries: unknown[] = reads.mock.calls.map((call) => call.result);
      const responses = await Promise.all(queries.filter((result) => result instanceof Promise));
      expect(responses).toMatchObject([{ rowCount: 1 }, { rowCount: 1 }]);
      expect(first.past.rows).toHaveLength(12);
      expect(first.past.rows.slice(0, 2)).toMatchObject([
        { planId: '0', evidence: 'performed', key: 'E' },
        { planId: '0', evidence: 'scheduled', key: 'G' },
      ]);
      expect(first.coming.rows).toHaveLength(12);
      expect(first.coming.rows[0]).toMatchObject({ planId: '1', evidence: 'upcoming' });
      expect(first.coming.hasNext).toBe(true);
      const second = await details(1);
      expect(second.past.rows[0]?.planId).toBe('-6');
      expect(second.past.hasNext).toBe(true);
      expect(second.coming).toMatchObject({
        rows: [{ planId: '13' }, { planId: '14' }],
        hasNext: false,
      });
      const last = await details(43);
      expect(last.past.rows).toHaveLength(6);
      expect(last.past.rows.at(-1)?.planId).toBe('-260');
      expect(last.past.hasNext).toBe(false);
      expect(last.lastPerformed).toBe(first.lastPerformed);
      expect(last.performed).toBe(first.performed);

      // A correction must leave the other service's physical index rows in place.
      await db.$client.query(`
        UPDATE planner_plan SET times = times ||
          '[{"kind":"service","id":"late","time":"11:00","dayOffset":1}]'::jsonb WHERE id = '0';
      `);
      const readLate = async () => {
        const { rows } = await db.$client.query<{
          performed: boolean;
          xmin: string;
          date: string;
        }>(`
          SELECT performed, xmin::text, date::text FROM planner_music_appearance
          WHERE plan_id = '0' AND service_id = 'late' ORDER BY performed
        `);
        return rows;
      };
      expect(await readLate()).toMatchObject([{ performed: false, date: '2026-03-30' }]);
      await db.$client.query(`
        INSERT INTO planner_completion (church_id, plan_id, service_id, token, songs, author_id, updated_at)
          SELECT church_id, plan_id, 'late', 'second', songs, author_id, now()
          FROM planner_completion WHERE plan_id = '0' AND service_id = 'early';
      `);
      const untouched = await readLate();
      expect(untouched).toMatchObject([
        { performed: false, date: '2026-03-30' },
        { performed: true, date: '2026-03-30' },
      ]);
      await db.$client.query(`
        UPDATE planner_completion SET songs = '[]' WHERE plan_id = '0' AND service_id = 'early'
      `);
      expect(await readLate()).toEqual(untouched);
      const early = await db.$client.query(`
        SELECT performed FROM planner_music_appearance WHERE plan_id = '0' AND service_id = 'early'
      `);
      expect(early.rows).toEqual([{ performed: false }]);
      await db.$client.query(
        "DELETE FROM planner_completion WHERE plan_id = '0' AND service_id = 'early'",
      );
      expect(await readLate()).toEqual(untouched);
      await db.$client.query(
        "DELETE FROM planner_completion WHERE plan_id = '0' AND service_id = 'late'",
      );
      expect(await readLate()).toMatchObject([{ performed: false }]);
    });
  });
});

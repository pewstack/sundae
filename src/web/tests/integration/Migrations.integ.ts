import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { mock } from 'node:test';
import { expect, test } from '@playwright/test';
import { plannerRights } from '@sundae/app-planner/permissions';
import { readMusicHistory } from '@sundae/app-planner/queries';
import type { Database } from '@sundae/libs/db';
import type { PermissionSet } from '@sundae/libs/registry';
import { buildObjectKey } from '@sundae/libs/storage/keys';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import journal from '../../../../migrations/meta/_journal.json' with { type: 'json' };
import { withPostgres } from './PostgresFixture';

const migrationsFolder = path.resolve(import.meta.dirname, '../../../../migrations');

async function migrateThrough(db: Database, index: number) {
  // Drizzle skips migrations at or before the last deployed timestamp.
  const entries = journal.entries.slice(0, index + 1);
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

  test('isolates saved comparisons by church and account after the notes upgrade', async () => {
    await withPostgres(async (db) => {
      await migrateThrough(db, 21);
      await db.$client.query(`
        INSERT INTO "user" (id, name, email) VALUES
          ('sam', 'Sam', 'sam@example.com'), ('jo', 'Jo', 'jo@example.com');
        INSERT INTO organization (id, name, slug) VALUES ('org', 'Churches', 'churches');
        INSERT INTO church (id, name, slug, organization_id) VALUES
          ('north', 'North', 'north', 'org'), ('south', 'South', 'south', 'org');
      `);
      await migrateTwice(db);
      await db.$client.query(`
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

  test('preserves legacy Planner duties without activating dormant grants', async () => {
    await withPostgres(async (db) => {
      await migrateThrough(db, 10);
      await db.$client.query(`
        INSERT INTO organization (id, name, slug) VALUES ('org', 'Churches', 'churches');
        INSERT INTO church (id, name, slug, organization_id) VALUES ('north', 'North', 'north', 'org');
        INSERT INTO church_role (id, church_id, name, permission) VALUES
          ('member', 'north', 'member', '{"planner.plans":["read"],"planner.publication":["write"]}'),
          ('editor', 'north', 'editor', '{"planner.plans":["write","read"],"songs.library":["read"]}'),
          ('lead', 'north', 'lead', '{"planner.plans":["read","write"],"planner.scheduling":["write"],"planner.publication":["write"]}'),
          ('unused', 'north', 'unused', '{"planner.plans":["write"],"planner.scheduling":["write"]}');
      `);
      await migrateTwice(db);
      const roles = await db.$client.query<{
        id: string;
        permission: PermissionSet;
      }>('SELECT id, permission::jsonb AS permission FROM church_role ORDER BY id');
      const editor = {
        'planner.plans': ['read'],
        'planner.drafts': ['read', 'write'],
        'planner.creation': ['write'],
        'planner.order': ['write'],
        'planner.serviceTypes': ['write'],
        'planner.templates': ['write'],
        'planner.status': ['write'],
        'planner.history': ['read'],
      };
      expect(roles.rows).toEqual([
        { id: 'editor', permission: { ...editor, 'songs.library': ['read'] } },
        {
          id: 'lead',
          permission: {
            ...editor,
            'planner.publication': ['write'],
            'planner.reports': ['write'],
            'planner.scheduling': ['read', 'write'],
            'planner.positions': ['write'],
            'planner.requests': ['write'],
          },
        },
        {
          id: 'member',
          permission: {
            'planner.plans': ['read'],
            'planner.publication': ['write'],
          },
        },
        {
          id: 'unused',
          permission: {
            'planner.plans': ['write'],
            'planner.scheduling': ['write'],
          },
        },
      ]);
    });
  });

  test('keeps accepted labeled positions and explicit scheduling grants on the team upgrade', async () => {
    await withPostgres(async (db) => {
      await migrateThrough(db, 11);
      const grant = {
        'planner.plans': ['read'],
        'planner.drafts': ['read'],
        'planner.scheduling': ['read', 'write'],
      };
      await db.$client.query(`
        INSERT INTO "user" (id, name, email) VALUES ('volunteer', 'Grace', 'grace@example.com');
        INSERT INTO organization (id, name, slug) VALUES ('org', 'Churches', 'churches');
        INSERT INTO church (id, name, slug, organization_id) VALUES ('north', 'North', 'north', 'org');
        INSERT INTO church_role (id, church_id, name, permission)
          VALUES ('coordinator', 'north', 'coordinator', '${JSON.stringify(grant)}');
        INSERT INTO planner_service_type (church_id, id, name, venue, timezone, time)
          VALUES ('north', 'sunday', 'Sunday', '', 'UTC', '09:00');
        INSERT INTO planner_plan (church_id, id, service_type_id, date, timezone, title, theme, scripture, venue, notes, times)
          VALUES ('north', 'plan', 'sunday', CURRENT_DATE, 'UTC', 'Sunday', '', '', '', '', '[]');
        INSERT INTO planner_position (church_id, plan_id, id, name, group_label, user_id, membership, request_id, status)
          VALUES ('north', 'plan', 'keys', 'Keys', 'Band', 'volunteer', '["org-member","member"]', 'request', 'accepted'),
                 ('north', 'plan', 'drums', 'Drums', 'Band', 'volunteer', '["org-member","member"]', 'prior', 'declined');
      `);
      await migrateTwice(db);
      await db.$client.query(
        "INSERT INTO church_team (church_id, id, name) VALUES ('north', 'band', 'Band')",
      );
      const rows = await db.$client.query(
        "SELECT group_label, user_id, membership, request_id, status, team_id, team_position_id, seat, signup_id, decline_reason, substitute, declined_users, automatic FROM planner_position WHERE id = 'keys'",
      );
      expect(rows.rows).toEqual([
        {
          group_label: 'Band',
          user_id: 'volunteer',
          membership: '["org-member","member"]',
          request_id: 'request',
          status: 'accepted',
          team_id: null,
          team_position_id: null,
          seat: null,
          signup_id: null,
          decline_reason: null,
          substitute: null,
          declined_users: null,
          automatic: null,
        },
      ]);
      const declined = await db.$client.query(
        "SELECT declined_users, automatic FROM planner_position WHERE id = 'drums'",
      );
      expect(declined.rows).toEqual([{ declined_users: ['volunteer'], automatic: null }]);
      const history = await db.$client.query('SELECT version FROM planner_reschedule');
      const notices = await db.$client.query('SELECT id FROM planner_notice');
      expect(history.rows).toEqual([]);
      expect(notices.rows).toEqual([]);
      const roles = await db.$client.query('SELECT permission::jsonb AS grant FROM church_role');
      expect(roles.rows).toEqual([{ grant }]);
    });
  });

  test('preserves the church logo when upgrading to Planner from main', async () => {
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

      await migrateTwice(db);
      const church = await db.$client.query("SELECT logo FROM church WHERE id = 'north'");
      expect(church.rows).toEqual([{ logo }]);
    });
  });

  test('preserves failed deliveries without imposing a delay on upgrade', async () => {
    await withPostgres(async (db) => {
      await migrateThrough(db, 4);
      await db.$client.query(`
        INSERT INTO organization (id, name, slug) VALUES ('org', 'Churches', 'churches');
        INSERT INTO church (id, name, slug, organization_id) VALUES ('north', 'North', 'north', 'org');
        INSERT INTO planner_service_type (church_id, id, name, venue, timezone, time)
          VALUES ('north', 'sunday', 'Sunday', '', 'UTC', '09:00');
        INSERT INTO planner_plan (church_id, id, service_type_id, date, timezone, title, theme, scripture, venue, notes, times)
          VALUES ('north', 'plan', 'sunday', CURRENT_DATE, 'UTC', 'Sunday', '', '', '', '', '[]');
        INSERT INTO planner_position (church_id, plan_id, id, name)
          VALUES ('north', 'plan', 'piano', 'Piano');
        INSERT INTO planner_delivery (church_id, id, position_id, request_id, reminder, locale, outcome)
          VALUES ('north', 'message', 'piano', 'request', false, 'en', 'failed');
      `);

      await migrateTwice(db);
      const queued = await db.$client.query('SELECT id FROM planner_outbox');
      expect(queued.rows).toEqual([]);
      const history = await db.$client.query(
        'SELECT id, outcome, retry_at, payload_digest FROM planner_delivery',
      );
      expect(history.rows).toEqual([
        { id: 'message', outcome: 'failed', retry_at: null, payload_digest: null },
      ]);
    });
  });

  test('seeds calendar revisions from the latest acceptance in each plan on upgrade', async () => {
    await withPostgres(async (db) => {
      await migrateThrough(db, 5);
      await db.$client.query(`
        INSERT INTO organization (id, name, slug) VALUES ('org', 'Churches', 'churches');
        INSERT INTO church (id, name, slug, organization_id) VALUES
          ('north', 'North', 'north', 'org'), ('south', 'South', 'south', 'org');
        INSERT INTO planner_service_type (church_id, id, name, venue, timezone, time)
          SELECT id, 'sunday', 'Sunday', '', 'UTC', '09:00' FROM church;
        INSERT INTO planner_plan (church_id, id, service_type_id, date, timezone, title, theme, scripture, venue, notes, times, version)
          SELECT id, 'plan', 'sunday', CURRENT_DATE, 'UTC', 'Sunday', '', '', '', '', '[]', 12 FROM church;
        INSERT INTO planner_position (church_id, plan_id, id, name, status, responded_at) VALUES
          ('north', 'plan', 'piano', 'Piano', 'accepted', '2030-01-01T10:00:00Z'),
          ('north', 'plan', 'choir', 'Choir', 'accepted', '2030-01-01T10:00:10.999Z'),
          ('north', 'plan', 'sound', 'Sound', 'declined', '2030-01-01T10:00:20Z');
      `);

      await migrateTwice(db);
      const plans = await db.$client.query(
        'SELECT calendar_version, calendar_updated_at FROM planner_plan ORDER BY church_id',
      );
      expect(plans.rows).toEqual([
        { calendar_version: 12, calendar_updated_at: new Date('2030-01-01T10:00:10Z') },
        { calendar_version: null, calendar_updated_at: null },
      ]);
    });
  });

  test('cascades populated histories and deliveries only within the deleted tenant', async () => {
    await withPostgres(async (db) => {
      await migrateThrough(db, 9);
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
        INSERT INTO planner_publication (church_id, id, service_type_id, date, timezone, title, theme,
          scripture, venue, notes, times, service_order, service_name, author_id, author, published_at, changes)
          SELECT church_id, id, service_type_id, date, timezone, title, theme, scripture, venue, notes,
            times, service_order, 'Sunday', 'editor', 'Editor', now(), '[]' FROM planner_plan;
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
      await migrateTwice(db);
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

  test('pages five years of approved music after upgrading without republishing', async () => {
    await withPostgres(async (db) => {
      await migrateThrough(db, 6);
      const songId = crypto.randomUUID();
      await db.$client.query(`
        INSERT INTO organization (id, name, slug) VALUES ('org', 'Churches', 'churches');
        INSERT INTO church (id, name, slug, organization_id, timezone)
          VALUES ('north', 'North', 'north', 'org', 'America/New_York');
        INSERT INTO planner_service_type (church_id, id, name, venue, timezone, time)
          VALUES ('north', 'sunday', 'Sunday', '', 'UTC', '09:00');
        INSERT INTO song (church_id, id, title, writer, artist, language, credits, source)
          VALUES ('north', '${songId}', 'Daybreak', '', '', '', '', '');
        INSERT INTO song_arrangement VALUES ('north', 'original', '${songId}', 'Original', 1);
        INSERT INTO song_revision (church_id, id, arrangement_id, revision, fields, search, published_by)
          VALUES ('north', 'revision', 'original', 1, '{"arrangement":"Original"}', '', 'Editor');
        INSERT INTO planner_plan (church_id, id, service_type_id, date, timezone, title, theme, scripture, venue, notes, times, service_order)
          SELECT 'north', n, 'sunday', date '2026-03-29' + n * 7, 'UTC', '', '', '', '', '',
            '[{"kind":"service","id":"early","time":"09:00"}]',
            '{"items":[{"id":"item","revisionId":"revision","key":"G","leader":"Jo"}]}'
          FROM generate_series(-260, 14) n;
        INSERT INTO planner_publication (church_id, id, service_type_id, date, timezone, title, theme, scripture, venue, notes, times, service_order, service_name, author_id, author, published_at, changes)
          SELECT church_id, id, service_type_id, date, timezone, title, theme, scripture, venue, notes, times, service_order, 'Sunday', 'editor', 'Editor', now(), '[]'
          FROM planner_plan;
        INSERT INTO planner_completion (church_id, plan_id, service_id, token, songs, author_id, updated_at)
          SELECT church_id, id, 'early', 'token', '[{"id":"item","revisionId":"revision","key":"E","leader":"Jo","skipped":false}]', 'editor', now()
          FROM planner_plan WHERE date <= date '2026-03-29';
      `);
      await migrateTwice(db);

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
        UPDATE planner_publication SET times = times ||
          '[{"kind":"service","id":"late","time":"11:00"}]'::jsonb WHERE id = '0';
        INSERT INTO planner_completion (church_id, plan_id, service_id, token, songs, author_id, updated_at)
          SELECT church_id, plan_id, 'late', 'second', songs, author_id, now()
          FROM planner_completion WHERE plan_id = '0' AND service_id = 'early';
      `);
      const readLate = async () => {
        const { rows } = await db.$client.query<{ performed: boolean; xmin: string }>(`
          SELECT performed, xmin::text FROM planner_music_appearance
          WHERE plan_id = '0' AND service_id = 'late' ORDER BY performed
        `);
        return rows;
      };
      const untouched = await readLate();
      expect(untouched).toHaveLength(2);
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
    });
  });
});

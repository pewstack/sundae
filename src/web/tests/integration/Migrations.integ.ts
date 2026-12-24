import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import type { Database } from '@sundae/libs/db';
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
      const history = await db.$client.query('SELECT id, outcome, retry_at FROM planner_delivery');
      expect(history.rows).toEqual([{ id: 'message', outcome: 'failed', retry_at: null }]);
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
});

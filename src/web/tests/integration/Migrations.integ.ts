import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import type { Database } from '@sundae/libs/db';
import { buildObjectKey } from '@sundae/libs/storage/keys';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import journal from '../../../../migrations/meta/_journal.json' with { type: 'json' };
import { withPostgres } from './PostgresFixture';

const migrationsFolder = path.resolve(import.meta.dirname, '../../../../migrations');

async function migrateThrough(db: Database, last: number) {
  // Drizzle skips migrations at or before the last deployed timestamp.
  const entries = journal.entries.slice(0, last + 1);
  expect(entries[3]).toMatchObject({ tag: '0003_famous_mephisto', when: 1_798_627_950_780 });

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

  const tables = await db.$client.query(`
    SELECT table_name FROM information_schema.tables
    WHERE table_schema = 'public' AND starts_with(table_name, 'planner_')
    ORDER BY table_name
  `);
  expect(tables.rows).toEqual([
    { table_name: 'planner_plan' },
    { table_name: 'planner_service_type' },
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

  test('preserves church logos and role grants when upgrading from 0003', async () => {
    await withPostgres(async (db) => {
      await migrateThrough(db, 3);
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

  test('keeps service types and grants intact when adding dated plans to 0004', async () => {
    await withPostgres(async (db) => {
      await migrateThrough(db, 4);
      await db.$client.query(`
        INSERT INTO organization (id, name, slug) VALUES ('org', 'Churches', 'churches');
        INSERT INTO church (id, name, slug, organization_id) VALUES
          ('north', 'North', 'north', 'org'), ('south', 'South', 'south', 'org');
        INSERT INTO church_role (id, church_id, name, permission)
          VALUES ('editor', 'north', 'editor', '{"planner.serviceTypes":["read","write"]}');
        INSERT INTO planner_service_type (church_id, id, name, venue, timezone, time, version)
          VALUES ('north', 'type', 'Sunday', 'Hall', 'Europe/Stockholm', '10:00', 3);
      `);
      await migrateTwice(db);
      const types = await db.$client.query('SELECT * FROM planner_service_type');
      expect(types.rows).toEqual([
        {
          church_id: 'north',
          id: 'type',
          name: 'Sunday',
          venue: 'Hall',
          timezone: 'Europe/Stockholm',
          time: '10:00',
          version: 3,
        },
      ]);
      const roles = await db.$client.query('SELECT permission::jsonb FROM church_role');
      expect(roles.rows).toEqual([{ permission: { 'planner.serviceTypes': ['read', 'write'] } }]);
      await expect(
        db.$client.query(`
        INSERT INTO planner_plan (church_id, id, service_type_id, date, timezone, title, theme,
          scripture, venue, notes, times)
          VALUES ('south', 'plan', 'type', '2027-01-03', 'UTC', '', '', '', '', '', '[]')
      `),
      ).rejects.toMatchObject({ code: '23503', constraint: 'planner_plan_service_type_fk' });
    });
  });
});

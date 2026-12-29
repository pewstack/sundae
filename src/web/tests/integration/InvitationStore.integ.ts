import path from 'node:path';
import { expect, test } from '@playwright/test';
import { listPendingInvitations } from '@sundae/app-organizations/queries';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { withPostgres } from './PostgresFixture';

test.describe('Pending invitations', () => {
  test('lists a new invitation after a hundred historical invitations', async () => {
    await withPostgres(async (db) => {
      await migrate(db, {
        migrationsFolder: path.resolve(import.meta.dirname, '../../../../migrations'),
      });
      await db.$client.query(`
        INSERT INTO organization (id, name, slug) VALUES ('a','North','north'), ('b','South','south');
        INSERT INTO "user" (id, name, email) VALUES ('owner','Owner','owner@example.org');
        INSERT INTO organization_invitation (id, organization_id, email, status, expires_at, inviter_id)
          SELECT n, 'a', n || '@example.org', 'accepted', now() + interval '1 day', 'owner'
          FROM generate_series(1, 100) n;
        INSERT INTO organization_invitation (id, organization_id, email, expires_at, inviter_id) VALUES
          ('expired','a','expired@example.org',now() - interval '1 day','owner'),
          ('other','b','other@example.org',now() + interval '1 day','owner'),
          ('new','a','guest@example.org',now() + interval '1 day','owner');
      `);
      expect(await listPendingInvitations({ db, organizationId: 'a' })).toEqual([
        { id: 'new', email: 'guest@example.org', role: null },
      ]);
    });
  });
});

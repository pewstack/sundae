import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { expect, test } from '@playwright/test';
import { listPendingInvitations } from '@sundae/app-organizations/queries';
import { createDbConnection } from '@sundae/libs/db';
import { migrate } from 'drizzle-orm/node-postgres/migrator';

test.describe('Pending invitations', () => {
  test('lists a new invitation after a hundred historical invitations', async () => {
    const data = await PGlite.create({ extensions: { pg_trgm } });
    const server = new PGLiteSocketServer({ db: data, port: 0 });
    await server.start();
    const db = createDbConnection({
      connectionString: `postgresql://postgres:postgres@${server.getServerConn()}/postgres`,
      maxConnections: 1,
    });
    try {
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
    } finally {
      await db.$client.end();
      await server.stop();
      await data.close();
    }
  });
});

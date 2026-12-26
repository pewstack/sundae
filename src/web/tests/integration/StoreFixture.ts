import { readdir, readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { createDbConnection } from '@sundae/libs/db';

export async function migrateStore(execute: (sql: string) => Promise<unknown>) {
  const folder = new URL('../../../../migrations/', import.meta.url);
  const contents = await readdir(folder);
  const files = contents.filter((file) => file.endsWith('.sql')).toSorted();
  const sources = await Promise.all(
    files.map(async (file) => await readFile(new URL(file, folder), 'utf-8')),
  );
  await execute(sources.join('\n'));
}

// Migrate once per worker. Reset all tenants between independent cases
// without keeping a new WebAssembly database alive for each test in the worker.
export async function openStore(seed: string, backup?: Blob) {
  const data = await PGlite.create({ loadDataDir: backup, extensions: { pg_trgm } });
  if (!backup) {
    await migrateStore(async (sql) => await data.exec(sql));
  }
  const server = new PGLiteSocketServer({ db: data, port: 0 });
  await server.start();
  const db = createDbConnection({
    connectionString: `postgresql://postgres:postgres@${server.getServerConn()}/postgres`,
    maxConnections: 1,
  });
  return {
    db,
    seed: async (statement: string) => await data.exec(statement),
    dump: async () => await data.dumpDataDir(),
    reset: async () => {
      await data.exec(`TRUNCATE organization, "user" CASCADE; ${seed}`);
    },
    close: async () => {
      await db.$client.end();
      await server.stop();
      await data.close();
    },
  };
}

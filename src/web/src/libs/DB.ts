import { createDbConnection } from '@sundae/libs/db';
import { Env } from './Env';
import { logger } from './Logger';

declare global {
  var cachedDrizzle: ReturnType<typeof createDbConnection> | undefined;
}

const db =
  globalThis.cachedDrizzle ??
  createDbConnection({
    connectionString: Env.DATABASE_URL,
    maxConnections: Env.DATABASE_POOL_MAX,
    onError: (error) => {
      logger.error(`Database pool error: ${error.message}`);
    },
  });

// Share the pool across hot reloads and across Next.js route bundles when
// a connection limit is set, so each bundle doesn't get its own allowance.
if (Env.NODE_ENV !== 'production' || Env.DATABASE_POOL_MAX !== undefined) {
  globalThis.cachedDrizzle = db;
}

export { db };

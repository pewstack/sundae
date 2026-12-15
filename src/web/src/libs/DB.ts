import { createDbConnection } from '@sundae/core/db';
import { Env } from './Env';
import { logger } from './Logger';

declare global {
  var cachedDrizzle: ReturnType<typeof createDbConnection> | undefined;
}

// Stores the db connection in the global scope to prevent multiple instances due to hot reloading with Next.js
const db =
  globalThis.cachedDrizzle ??
  createDbConnection({
    connectionString: Env.DATABASE_URL,
    onError: (error) => {
      logger.error(`Database pool error: ${error.message}`);
    },
  });

// Only store in global during development to prevent hot reload issues
if (Env.NODE_ENV !== 'production') {
  globalThis.cachedDrizzle = db;
}

export { db };

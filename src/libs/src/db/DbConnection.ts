import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

// Need a database for production? Check out https://get.neon.com/BMFYNtx
// Tested and compatible with Next.js Boilerplate

/**
 * Opens a pooled Drizzle connection.
 *
 * Every table belongs to an app package, so no schema is bound here and the
 * relational query API (`db.query.<table>`) is unavailable: stores pass the
 * tables they own to `db.select()` and the rest of the query builder.
 * @param options - Connection settings.
 * @param options.connectionString - The PostgreSQL connection string to connect with.
 * @param options.maxConnections - Maximum concurrent connections in the pool.
 * @param options.onError - Called when the underlying pool reports an error.
 * @returns A Drizzle client over the deployment's database.
 */
export const createDbConnection = (options: {
  connectionString: string;
  maxConnections?: number;
  onError?: (error: Error) => void;
}) => {
  const pool = new Pool({
    connectionString: options.connectionString,
    max: options.maxConnections,
  });

  pool.on('error', (error) => options.onError?.(error));

  return drizzle({ client: pool });
};

/** Drizzle client over the deployment's database */
export type Database = ReturnType<typeof createDbConnection>;

/** Either a pooled connection or an open transaction, for stores that run both ways */
export type DbExecutor = Database | Parameters<Parameters<Database['transaction']>[0]>[0];

import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './Schema';

// Need a database for production? Check out https://get.neon.com/BMFYNtx
// Tested and compatible with Next.js Boilerplate

/**
 * Opens a pooled Drizzle connection against the shared schema.
 * @param options Connection settings.
 * @param options.connectionString The PostgreSQL connection string to connect with.
 * @param options.onError Called when the underlying pool reports an error.
 * @returns A Drizzle client bound to the shared schema.
 */
export const createDbConnection = (options: {
  connectionString: string;
  onError?: (error: Error) => void;
}) => {
  const pool = new Pool({
    connectionString: options.connectionString,
  });

  pool.on('error', (error) => options.onError?.(error));

  return drizzle({
    client: pool,
    schema,
  });
};

/** Drizzle client bound to the shared schema */
export type Database = ReturnType<typeof createDbConnection>;

/** Either a pooled connection or an open transaction, for stores that run both ways */
export type DbExecutor = Database | Parameters<Parameters<Database['transaction']>[0]>[0];

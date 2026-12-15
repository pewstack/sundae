import type { Database } from '../db/DbConnection';
import type { Logger } from '../logger/Logger';

/**
 * Platform services an app receives from its host. Apps never build these
 * themselves, which is what keeps `process.env` an application concern.
 */
export type AppRuntime = {
  db: Database;
  logger: Logger;
};

import type { Database } from '../db/DbConnection';
import type { Logger } from '../logger/Logger';
import type { ObjectStorage } from '../storage/ObjectStorage';

/**
 * Platform services an app receives from its host. Apps never build these
 * themselves, which is what keeps `process.env` an application concern.
 */
export type AppRuntime = {
  db: Database;
  logger: Logger;
  storage: ObjectStorage;
};

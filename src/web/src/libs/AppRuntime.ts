import type { AppRuntime } from '@sundae/libs/registry';
import { db } from './DB';
import { logger } from './Logger';
import { storage } from './Storage';

/**
 * Platform services handed to app packages. Keeping this separate from the
 * registry means a component that only checks whether an app is enabled does
 * not pull the database pool into its module graph.
 */
export const appRuntime: AppRuntime = { db, logger, storage };

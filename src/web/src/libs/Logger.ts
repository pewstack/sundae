import { createLogger } from '@sundae/libs/logger';
import { Env } from './Env';

export const logger = await createLogger({ level: Env.NEXT_PUBLIC_LOGGING_LEVEL });

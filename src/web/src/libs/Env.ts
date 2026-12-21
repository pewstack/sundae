import { createEnv } from '@t3-oss/env-nextjs';
import * as z from 'zod';

const isProduction = process.env.NODE_ENV === 'production';

export const Env = createEnv({
  server: {
    BETTER_AUTH_SECRET: isProduction ? z.string().min(32) : z.string().min(32).optional(),
    DATABASE_URL: z.string().min(1),
    DATABASE_POOL_MAX: z.coerce.number().int().positive().optional(),
    RESEND_API_KEY: z.string().trim().optional(),
    EMAIL_FROM: z.email().or(z.literal('')).optional(),
    // Lets the end-to-end suite sign up many users in quick succession
    AUTH_RATE_LIMIT_DISABLED: z.stringbool().default(false),
  },
  client: {
    NEXT_PUBLIC_APP_URL: isProduction ? z.url() : z.string().optional(),
    NEXT_PUBLIC_LOGGING_LEVEL: z
      .enum(['error', 'info', 'debug', 'warning', 'trace', 'fatal'])
      .default('info'),
  },
  shared: {
    NODE_ENV: z.enum(['test', 'development', 'production']).optional(),
  },
  // You need to destructure all the keys manually
  runtimeEnv: {
    BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET,
    DATABASE_URL: process.env.DATABASE_URL,
    DATABASE_POOL_MAX: process.env.DATABASE_POOL_MAX,
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    EMAIL_FROM: process.env.EMAIL_FROM,
    AUTH_RATE_LIMIT_DISABLED: process.env.AUTH_RATE_LIMIT_DISABLED,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    NEXT_PUBLIC_LOGGING_LEVEL: process.env.NEXT_PUBLIC_LOGGING_LEVEL,
    NODE_ENV: process.env.NODE_ENV,
  },
});

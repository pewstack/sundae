import { createEnv } from '@t3-oss/env-nextjs';
import * as z from 'zod';

const isProduction = process.env.NODE_ENV === 'production';

// A deployment that keeps its uploads in a directory has no bucket to name, so
// only the `s3` driver makes the connection settings below mandatory. The
// default matches `STORAGE_DRIVER` below: unset means `s3`.
const needsBucket = isProduction && process.env.STORAGE_DRIVER !== 'file';

export const Env = createEnv({
  server: {
    BETTER_AUTH_SECRET: isProduction ? z.string().min(32) : z.string().min(32).optional(),
    DATABASE_URL: z.string().min(1),
    DATABASE_POOL_MAX: z.coerce.number().int().positive().optional(),
    RESEND_API_KEY: z.string().trim().optional(),
    PLANNER_JOB_SECRET: z.string().min(32).or(z.literal('')).optional(),
    PLANNER_PUSH_PUBLIC_KEY: z
      .string()
      .regex(/^[\w-]{87}$/u)
      .or(z.literal(''))
      .optional(),
    PLANNER_PUSH_PRIVATE_KEY: z
      .string()
      .regex(/^[\w-]{43}$/u)
      .or(z.literal(''))
      .optional(),
    PLANNER_PUSH_CONTACT: z.email().or(z.literal('')).optional(),
    EMAIL_FROM: z.email().or(z.literal('')).optional(),
    // Lets the end-to-end suite sign up many users in quick succession
    AUTH_RATE_LIMIT_DISABLED: z.stringbool().default(false),
    // Where uploaded files go: a bucket, or a directory on this machine
    STORAGE_DRIVER: z.enum(['s3', 'file']).default('s3'),
    // Only read by the `file` driver, and relative to the working directory
    FILE_STORAGE_DIRECTORY: z.string().min(1).default('.storage'),
    // Any S3-compatible service: SeaweedFS locally, AWS S3, MinIO or R2 when hosted
    S3_STORAGE_ENDPOINT: needsBucket ? z.url() : z.url().default('http://localhost:8333'),
    S3_STORAGE_REGION: z.string().min(1).default('us-east-1'),
    S3_STORAGE_BUCKET: z.string().min(1).default('sundae'),
    S3_STORAGE_ACCESS_KEY_ID: needsBucket
      ? z.string().min(1)
      : z.string().min(1).default('sundae-local-access-key'),
    S3_STORAGE_SECRET_ACCESS_KEY: needsBucket
      ? z.string().min(1)
      : z.string().min(1).default('sundae-local-secret-key'),
    // Gateways address a bucket as a URL path; AWS and R2 as a subdomain
    S3_STORAGE_FORCE_PATH_STYLE: z.stringbool().default(true),
    // Shows the sample accounts on the sign-in screen and allows
    // `scripts/demo-reset.ts` to wipe and reseed the database. Off by default.
    // Read at runtime rather than inlined, so a published image can turn this
    // on or off without a rebuild.
    DEMO_MODE: z.stringbool().default(false),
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
    PLANNER_JOB_SECRET: process.env.PLANNER_JOB_SECRET,
    PLANNER_PUSH_PUBLIC_KEY: process.env.PLANNER_PUSH_PUBLIC_KEY,
    PLANNER_PUSH_PRIVATE_KEY: process.env.PLANNER_PUSH_PRIVATE_KEY,
    PLANNER_PUSH_CONTACT: process.env.PLANNER_PUSH_CONTACT,
    EMAIL_FROM: process.env.EMAIL_FROM,
    AUTH_RATE_LIMIT_DISABLED: process.env.AUTH_RATE_LIMIT_DISABLED,
    STORAGE_DRIVER: process.env.STORAGE_DRIVER,
    FILE_STORAGE_DIRECTORY: process.env.FILE_STORAGE_DIRECTORY,
    S3_STORAGE_ENDPOINT: process.env.S3_STORAGE_ENDPOINT,
    S3_STORAGE_REGION: process.env.S3_STORAGE_REGION,
    S3_STORAGE_BUCKET: process.env.S3_STORAGE_BUCKET,
    S3_STORAGE_ACCESS_KEY_ID: process.env.S3_STORAGE_ACCESS_KEY_ID,
    S3_STORAGE_SECRET_ACCESS_KEY: process.env.S3_STORAGE_SECRET_ACCESS_KEY,
    S3_STORAGE_FORCE_PATH_STYLE: process.env.S3_STORAGE_FORCE_PATH_STYLE,
    DEMO_MODE: process.env.DEMO_MODE,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    NEXT_PUBLIC_LOGGING_LEVEL: process.env.NEXT_PUBLIC_LOGGING_LEVEL,
    NODE_ENV: process.env.NODE_ENV,
  },
});

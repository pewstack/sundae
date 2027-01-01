import { createEnv } from '@t3-oss/env-nextjs';
import * as z from 'zod';

const isProduction = process.env.NODE_ENV === 'production';

// A deployment that keeps its uploads in a directory has no bucket to name, so
// only the `s3` driver makes the connection settings below mandatory. The
// default matches `STORAGE_DRIVER` below: unset means `s3`.
const needsBucket = isProduction && process.env.STORAGE_DRIVER !== 'file';

// Compose passes a blank string for settings that the operator left unset.
const optionalSetting = (value: string | undefined) => (value === '' ? undefined : value);

// Existing deployments with a sender and Resend key keep working without a driver setting.
const emailDriver =
  optionalSetting(process.env.EMAIL_DRIVER) ??
  (process.env.RESEND_API_KEY?.trim() && process.env.EMAIL_FROM ? 'resend' : 'disabled');
const emailSetting = (driver: 'resend' | 'usesend' | 'smtp', value: string | undefined) =>
  emailDriver === driver ? optionalSetting(value) : undefined;
const useSendAllowInsecureHttp = emailSetting('usesend', process.env.USESEND_ALLOW_INSECURE_HTTP);
const requireUseSendHttps = isProduction && useSendAllowInsecureHttp !== 'true';
const smtpUser = emailSetting('smtp', process.env.SMTP_USER);
const smtpPassword = emailSetting('smtp', process.env.SMTP_PASSWORD);
const smtpAuth = smtpUser !== undefined || smtpPassword !== undefined;
const requiredSetting = z.string().trim().min(1);
const unusedSetting = z.string().default('');

export const Env = createEnv({
  server: {
    BETTER_AUTH_SECRET: isProduction ? z.string().min(32) : z.string().min(32).optional(),
    DATABASE_URL: z.string().min(1),
    DATABASE_POOL_MAX: z.coerce.number().int().positive().optional(),
    EMAIL_DRIVER: z.enum(['disabled', 'resend', 'usesend', 'smtp']),
    EMAIL_FROM: emailDriver === 'disabled' ? unusedSetting : z.email(),
    RESEND_API_KEY: emailDriver === 'resend' ? requiredSetting : unusedSetting,
    USESEND_API_KEY: emailDriver === 'usesend' ? requiredSetting : unusedSetting,
    USESEND_ALLOW_INSECURE_HTTP: z.enum(['true', 'false']).optional(),
    USESEND_BASE_URL: z
      .url({ protocol: requireUseSendHttps ? /^https$/u : /^https?$/u })
      .refine((value) => {
        const url = URL.parse(value);
        // URL.search and URL.hash hide empty query and fragment delimiters.
        return url && !url.username && !url.password && !/[?#]/u.test(value);
      })
      .optional(),
    SMTP_HOST: emailDriver === 'smtp' ? requiredSetting : unusedSetting,
    SMTP_PORT: z.coerce.number().int().min(1).max(65_535).default(587),
    SMTP_SECURE: z.stringbool().optional(),
    SMTP_USER: smtpAuth ? requiredSetting : unusedSetting,
    SMTP_PASSWORD: smtpAuth ? z.string().min(1) : unusedSetting,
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
    EMAIL_DRIVER: emailDriver,
    EMAIL_FROM: process.env.EMAIL_FROM,
    RESEND_API_KEY: emailSetting('resend', process.env.RESEND_API_KEY),
    USESEND_API_KEY: emailSetting('usesend', process.env.USESEND_API_KEY),
    USESEND_ALLOW_INSECURE_HTTP: useSendAllowInsecureHttp,
    USESEND_BASE_URL: emailSetting('usesend', process.env.USESEND_BASE_URL),
    SMTP_HOST: emailSetting('smtp', process.env.SMTP_HOST),
    SMTP_PORT: emailSetting('smtp', process.env.SMTP_PORT),
    SMTP_SECURE: emailSetting('smtp', process.env.SMTP_SECURE),
    SMTP_USER: smtpUser,
    SMTP_PASSWORD: smtpPassword,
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

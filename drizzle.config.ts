import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  out: './migrations',
  // Every table belongs to an app package, so one glob covers the whole
  // deployment and writes a single migration history
  schema: './src/apps/*/src/db/schema/*.ts',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL ?? '',
  },
  verbose: true,
  strict: true,
});

import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  out: './migrations',
  // Platform tables plus the tables every installed app package owns, so one
  // migration history covers the whole deployment
  schema: ['./src/db/Schema.ts', '../../apps/*/src/db/Schema.ts'],
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL ?? '',
  },
  verbose: true,
  strict: true,
});

import { defineConfig } from '@playwright/test';

// Separate workers release each embedded database before the next suite starts.
// None of these fixtures needs a browser or a Next.js server.
const projects = [
  {
    name: 'postgres',
    testMatch: [
      '**/InvitationStore.integ.ts',
      '**/Migrations.integ.ts',
      '**/*Concurrency.integ.ts',
    ],
  },
  { name: 'planner', testMatch: ['**/Planner.integ.ts'] },
  { name: 'songs', testMatch: ['**/Songs.integ.ts'] },
  { name: 'seed', testMatch: ['**/Seed.integ.ts'] },
];

export default defineConfig({
  testDir: './tests/integration',
  testMatch: projects.flatMap((project) => project.testMatch),
  projects,
  metadata: { requirePostgres: true },
  forbidOnly: true,
  workers: 1,
  expect: { timeout: 15_000 },
  reporter: [['list'], ['json', { outputFile: 'test-results/postgres.json' }]],
});

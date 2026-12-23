import { access, readFile, readdir } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';

const appsDirectory = new URL('../../src/apps/', import.meta.url);

const entries = await readdir(appsDirectory, { withFileTypes: true });
const directories = entries
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .toSorted();

// A directory with no package.json is build output, not a package: `tsc`
// leaves one behind for an app removed from the workspace.
const packageDirectories = await Promise.all(
  directories.map(async (name) => {
    const hasPackageJson = await access(new URL(`${name}/package.json`, appsDirectory))
      .then(() => true)
      .catch(() => false);
    return hasPackageJson ? name : null;
  }),
);
const appNames = packageDirectories.filter((name) => name !== null);

type SeederShape = { appId: string; run: unknown };

const isSeeder = (value: unknown): value is SeederShape =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as Partial<SeederShape>).appId === 'string' &&
  typeof (value as Partial<SeederShape>).run === 'function';

type AppPackageJson = { name: string; exports?: Record<string, unknown> };

const isAppPackageJson = (value: unknown): value is AppPackageJson =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as Partial<AppPackageJson>).name === 'string';

/**
 * Every installed app must either seed its own data or say it has none, so a
 * new app can never be silently missing from `mise run db:seed` and its test
 * scenarios. A missing `./seed` export, or one that exports neither a
 * `Seeder` nor `null`, fails this check.
 */
describe('app seed coverage', () => {
  it.each(appNames)(
    '%s declares and exports a seeder, or opts out',
    async (name) => {
      const source = await readFile(new URL(`${name}/package.json`, appsDirectory), 'utf-8');
      const packageJson: unknown = JSON.parse(source);
      if (!isAppPackageJson(packageJson)) {
        throw new Error(`${name}'s package.json has no "name"`);
      }

      expect(
        packageJson.exports?.['./seed'],
        `${name} must declare a "./seed" export`,
      ).toBeDefined();

      const seedModule: unknown = await import(`${packageJson.name}/seed`);
      const seeder =
        typeof seedModule === 'object' && seedModule !== null && 'seeder' in seedModule
          ? seedModule.seeder
          : undefined;

      expect(
        seeder === null || isSeeder(seeder),
        `${name}'s "./seed" must export "seeder" as a Seeder, or null to opt out`,
      ).toBeTruthy();
    },
    // Importing a whole app's module graph for the first time can be slower
    // than vitest's default test timeout.
    15_000,
  );
});

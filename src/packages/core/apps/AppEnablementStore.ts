import { and, eq } from 'drizzle-orm';
import type { Database } from '../db/DbConnection';
import { churchAppSchema } from '../db/Schema';
import type { AppEnablementCatalog } from './AppEnablement';

/**
 * Reads the apps a church switched on.
 *
 * The result is what the church asked for, not what runs: pass it through
 * `resolveEnabledApps` to drop apps whose dependencies are off.
 * @param db Connection to the platform schema.
 * @param churchId Church to read.
 * @returns Identifiers the church enabled, including any no package provides.
 */
export const readChurchApps = async (db: Database, churchId: string) => {
  const rows = await db
    .select({ appId: churchAppSchema.appId })
    .from(churchAppSchema)
    .where(and(eq(churchAppSchema.churchId, churchId), eq(churchAppSchema.enabled, true)));

  return rows.map((row) => row.appId);
};

/**
 * Switches one app on or off for a church.
 *
 * Dependencies are checked before the write, so a church never holds a
 * combination resolution would have to repair. `enabledAt` and `enabledBy`
 * record the last time the app was switched on and survive switching it off.
 * @param options Write settings.
 * @param options.db Connection to the platform schema.
 * @param options.catalog Apps this deployment offers.
 * @param options.churchId Church to change.
 * @param options.appId App to switch.
 * @param options.enabled Whether the church runs the app.
 * @param options.actorId User making the change, recorded when switching on.
 * @throws {Error} When the deployment offers no such app, a dependency is off, or another enabled app depends on this one.
 */
export const setChurchApp = async (options: {
  db: Database;
  catalog: AppEnablementCatalog;
  churchId: string;
  appId: string;
  enabled: boolean;
  actorId?: string;
}) => {
  const { db, catalog, churchId, appId, enabled } = options;
  const app = catalog.apps.find((candidate) => candidate.id === appId);

  if (!app) {
    throw new Error(`This deployment does not offer: ${appId}`);
  }

  const current = new Set(await readChurchApps(db, churchId));

  if (enabled) {
    const missing = app.depends_on?.filter((id) => !current.has(id)) ?? [];

    if (missing.length > 0) {
      throw new Error(`Cannot enable "${appId}" before: ${missing.join(', ')}`);
    }
  } else {
    const dependents = catalog.apps
      .filter((candidate) => current.has(candidate.id) && candidate.depends_on?.includes(appId))
      .map((candidate) => candidate.id);

    if (dependents.length > 0) {
      throw new Error(`Cannot disable "${appId}" while enabled: ${dependents.join(', ')}`);
    }
  }

  const enablement = enabled ? { enabledAt: new Date(), enabledBy: options.actorId ?? null } : {};

  await db
    .insert(churchAppSchema)
    .values({ id: crypto.randomUUID(), churchId, appId, enabled, ...enablement })
    .onConflictDoUpdate({
      target: [churchAppSchema.churchId, churchAppSchema.appId],
      set: { enabled, updatedAt: new Date(), ...enablement },
    });
};

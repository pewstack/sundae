import type { Database, DbExecutor } from '@sundae/libs/db';
import type { AppEnablementCatalog } from '@sundae/libs/registry';
import { dependencyGroup } from '@sundae/libs/registry';
import { and, eq } from 'drizzle-orm';
import { churchTable } from '../schema/Church';
import { churchAppTable } from '../schema/ChurchApp';

/**
 * Reads the apps a church switched on.
 *
 * The result is what the church asked for, not what runs: pass it through
 * `resolveEnabledApps` to drop apps whose dependencies are off.
 * @param options - Lookup settings.
 * @param options.db - Connection to the platform schema, or an open transaction.
 * @param options.churchId - Church to read.
 * @returns Identifiers the church enabled, including any no package provides.
 */
export const readChurchApps = async (options: { db: DbExecutor; churchId: string }) => {
  const rows = await options.db
    .select({ appId: churchAppTable.appId })
    .from(churchAppTable)
    .where(and(eq(churchAppTable.churchId, options.churchId), eq(churchAppTable.enabled, true)));

  return rows.map((row) => row.appId);
};

/**
 * Switches an app, and any app mutually dependent on it, on or off for a church.
 *
 * The church row is locked for the read, the check and the write, so two
 * concurrent toggles cannot both pass and leave a combination resolution would
 * have to repair. Apps that depend on each other through a cycle switch
 * together, since toggling just one would leave the group impossible to
 * change afterward. `enabledAt` and `enabledBy` record the last time an app
 * was switched on and survive switching it off.
 * @param options - Write settings.
 * @param options.db - Connection to the platform schema.
 * @param options.catalog - Apps this deployment offers.
 * @param options.churchId - Church to change.
 * @param options.appId - App to switch.
 * @param options.enabled - Whether the church runs the app.
 * @param options.actorId - User making the change, recorded when switching on.
 * @throws {Error} When the deployment offers no such app, the app is required, a dependency outside the group is off, or another enabled app outside the group depends on it.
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

  if (app.required === true) {
    throw new Error(`Cannot switch a required app: ${appId}`);
  }

  const group = new Set(dependencyGroup(catalog.apps, appId));

  await db.transaction(async (tx) => {
    await tx
      .select({ id: churchTable.id })
      .from(churchTable)
      .where(eq(churchTable.id, churchId))
      .for('update');

    const current = new Set(await readChurchApps({ db: tx, churchId }));
    const resulting = new Set(current);

    for (const id of group) {
      if (enabled) {
        resulting.add(id);
      } else {
        resulting.delete(id);
      }
    }

    if (enabled) {
      const missing = new Set(
        catalog.apps
          .filter((candidate) => group.has(candidate.id))
          .flatMap((candidate) => candidate.depends_on ?? [])
          .filter((id) => !group.has(id) && !resulting.has(id)),
      );

      if (missing.size > 0) {
        throw new Error(`Cannot enable "${appId}" before: ${[...missing].join(', ')}`);
      }
    } else {
      const dependents = catalog.apps
        .filter(
          (candidate) =>
            !group.has(candidate.id) &&
            resulting.has(candidate.id) &&
            candidate.depends_on?.some((id) => group.has(id)),
        )
        .map((candidate) => candidate.id);

      if (dependents.length > 0) {
        throw new Error(`Cannot disable "${appId}" while enabled: ${dependents.join(', ')}`);
      }
    }

    const enablement = enabled ? { enabledAt: new Date(), enabledBy: options.actorId ?? null } : {};

    await tx
      .insert(churchAppTable)
      .values(
        [...group].map((id) => ({
          id: crypto.randomUUID(),
          churchId,
          appId: id,
          enabled,
          ...enablement,
        })),
      )
      .onConflictDoUpdate({
        target: [churchAppTable.churchId, churchAppTable.appId],
        set: { enabled, updatedAt: new Date(), ...enablement },
      });
  });
};

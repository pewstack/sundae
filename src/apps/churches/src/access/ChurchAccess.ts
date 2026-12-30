import type { Database } from '@sundae/libs/db';
import type { AppEnablementCatalog } from '@sundae/libs/registry';
import { resolveEnabledApps } from '@sundae/libs/registry';
import { readChurchApps } from '../db/queries/ChurchAppStore';
import { findChurchAccess } from '../db/queries/ChurchStore';
import { permissionsForChurchRole } from '../roles/ChurchRoles';

/**
 * Resolves what a user may do in one church.
 *
 * Nothing here reads a session, so the same answer serves a page request and a
 * connected LLM tool that carries only a user ID. Membership is read on every
 * call rather than trusted from earlier state, and the grant is narrowed to
 * the apps the church actually runs, so a permission for an app it switched
 * off decides nothing.
 * @param options - Resolution inputs.
 * @param options.db - Connection to the platform schema.
 * @param options.catalog - Apps this deployment offers.
 * @param options.churchId - Church to act in.
 * @param options.userId - User asking to act.
 * @returns The church and the permissions to decide with, or `null` when the user may not open it.
 */
export const resolveChurchAccess = async <TransKey extends string>(options: {
  db: Database;
  catalog: AppEnablementCatalog<TransKey>;
  churchId: string;
  userId: string;
}) => {
  const church = await findChurchAccess({
    db: options.db,
    churchId: options.churchId,
    userId: options.userId,
  });

  if (!church) {
    return null;
  }

  const apps = resolveEnabledApps({
    catalog: options.catalog,
    enabledIds: await readChurchApps({ db: options.db, churchId: options.churchId }),
  });

  return {
    church,
    apps,
    permissions: permissionsForChurchRole({ role: church.role, grant: church.grant, apps }),
  };
};

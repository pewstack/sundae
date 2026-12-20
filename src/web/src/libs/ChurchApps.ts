import { readChurchApps } from '@sundae/app-churches/queries';
import { permissionsForChurchRole } from '@sundae/app-churches/roles';
import { allows, resolveEnabledApps } from '@sundae/libs/registry';
import { cache } from 'react';
import { getActiveChurch, getChurchInOrganization } from '@/libs/ActiveChurch';
import { appCatalog, canAccessPublicApp, navigationFor } from '@/libs/Apps';
import { resolveDashboardApps } from '@/libs/DashboardNavigation';
import { db } from '@/libs/DB';

const getChurchApps = cache(async (churchId: string) => {
  const enabledIds = await readChurchApps({ db, churchId });
  return resolveEnabledApps({ catalog: appCatalog, enabledIds });
});

type Church = NonNullable<Awaited<ReturnType<typeof getActiveChurch>>>;

async function churchContext(church: Church) {
  const apps = await getChurchApps(church.id);
  const permissions = permissionsForChurchRole({ role: church.role, grant: church.grant, apps });
  return { church, apps, permissions };
}

// Settings URLs identify the church independently of the workspace switcher.
export async function getChurchSettings(churchId: string) {
  const church = await getChurchInOrganization(churchId);
  return church ? await churchContext(church) : null;
}

export async function requireChurchWrite(churchId: string, resource: string) {
  const settings = await getChurchSettings(churchId);
  if (!settings || !allows(settings.permissions, { [resource]: ['write'] })) {
    throw new Error('Not allowed to change this church');
  }
  return settings.church;
}

/**
 * Uses the same rules for the menu and the destination of a church switch.
 * @param target Verified membership in a new church, or omit for the active one.
 * @returns The user's permitted product apps in catalog order.
 */
export async function getDashboardApps(target?: Church) {
  const church = target ?? (await getActiveChurch());
  if (!church) {
    return [];
  }
  const { apps, permissions } = await churchContext(church);
  return resolveDashboardApps({ apps, permissions, navigationFor, canAccessPublicApp });
}

import { readChurchApps } from '@sundae/app-churches/queries';
import { permissionsForChurchRole } from '@sundae/app-churches/roles';
import { readRestriction } from '@sundae/app-planner/queries';
import { allows, resolveEnabledApps } from '@sundae/libs/registry';
import { cache } from 'react';
import { getChurchInOrganization } from '@/libs/ActiveChurch';
import { appCatalog, canAccessPublicApp, navigationFor } from '@/libs/Apps';
import { resolveDashboardApps } from '@/libs/DashboardNavigation';
import { db } from '@/libs/DB';
import { getSession } from './Auth';

const getChurchApps = cache(async (churchId: string) => {
  const enabledIds = await readChurchApps({ db, churchId });
  return resolveEnabledApps({ catalog: appCatalog, enabledIds });
});

type Church = NonNullable<Awaited<ReturnType<typeof getChurchInOrganization>>>;

async function churchContext(church: Church) {
  const apps = await getChurchApps(church.id);
  const permissions = permissionsForChurchRole({ role: church.role, grant: church.grant, apps });
  return { church, apps, permissions };
}

export type ChurchTarget = { organizationId: string; churchId: string };

// Settings URLs identify the church independently of the workspace switcher.
export async function getChurchSettings(target: ChurchTarget) {
  const church = await getChurchInOrganization(target.organizationId, target.churchId);
  return church ? await churchContext(church) : null;
}

export async function requireChurchWrite(target: ChurchTarget, resource: string) {
  const settings = await getChurchSettings(target);
  if (!settings || !allows(settings.permissions, { [resource]: ['write'] })) {
    throw new Error('Not allowed to change this church');
  }
  return settings.church;
}

/**
 * Uses the same rules for the menu and the destination of a church switch.
 * @param church - Verified church membership, or null on organization pages.
 * @returns The user's permitted product apps in catalog order.
 */
export async function getDashboardApps(church: Church | null) {
  if (!church) {
    return [];
  }
  const { apps, permissions } = await churchContext(church);
  const session =
    church.role !== 'admin' && permissions['planner.plans']?.includes('read')
      ? await getSession()
      : null;
  const restriction = session
    ? await readRestriction({ db, churchId: church.id, userId: session.user.id })
    : undefined;
  return resolveDashboardApps({
    apps,
    permissions,
    navigationFor,
    canAccessPublicApp,
    restriction,
  });
}

/**
 * Decides whether the active church offers its own settings screen.
 * @param church - Verified church membership, or null outside a church.
 * @returns Whether the member may read the church's configuration.
 */
export async function canReadChurchSettings(church: Church | null) {
  if (!church) {
    return false;
  }
  const { permissions } = await churchContext(church);
  return allows(permissions, { 'churches.settings': ['read'] });
}

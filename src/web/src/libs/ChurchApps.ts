import { readChurchApps } from '@sundae/app-churches/queries';
import { resolveEnabledApps } from '@sundae/libs/registry';
import { cache } from 'react';
import { getActiveChurch } from '@/libs/ActiveChurch';
import { appCatalog } from '@/libs/Apps';
import { db } from '@/libs/DB';

/**
 * Resolves the apps the active church runs.
 *
 * Kept apart from `Apps.ts` so a client component reading the catalog does not
 * pull the database into its bundle. Cached per request, so several guards and
 * a navigation menu cost one query.
 * @returns Apps that run for the active church, empty without one.
 */
export const getEnabledApps = cache(async () => {
  const church = await getActiveChurch();

  if (!church) {
    return [];
  }

  const enabledIds = await readChurchApps({ db, churchId: church.id });

  return resolveEnabledApps({ catalog: appCatalog, enabledIds });
});

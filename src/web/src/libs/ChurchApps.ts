import { getActiveChurchAccess } from '@/libs/ActiveChurch';

/**
 * Resolves the apps the active church runs.
 *
 * Kept apart from `Apps.ts` so a client component reading the catalog does not
 * pull the database into its bundle. The access lookup is cached per request,
 * so several guards and a navigation menu cost one query.
 * @returns Apps that run for the active church, empty without one.
 */
export const getEnabledApps = async () => {
  const access = await getActiveChurchAccess();

  return access?.apps ?? [];
};

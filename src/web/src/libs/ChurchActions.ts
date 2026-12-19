'use server';

import { createChurch, findChurchAccess, setChurchApp } from '@sundae/app-churches/queries';
import { ChurchCreateValidation } from '@sundae/app-churches/validations';
import { sessionTable } from '@sundae/app-users/db';
import { and, eq, isNull } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { getActiveChurch } from '@/libs/ActiveChurch';
import { appCatalog } from '@/libs/Apps';
import { getSession } from '@/libs/Auth';
import { churchCan, getDashboardApps } from '@/libs/ChurchApps';
import { churchLanding } from '@/libs/DashboardNavigation';
import { db } from '@/libs/DB';
import { organizationCan } from '@/libs/OrganizationPermissions';

const requireSession = async () => {
  const session = await getSession();

  if (!session) {
    throw new Error('Not signed in');
  }

  return session;
};

const openChurch = async (options: {
  session: { id: string; activeOrganizationId?: string | null };
  church: { id: string; organizationId: string };
}) => {
  // Save the verified pair together, provided this request still owns the same context.
  const previous = options.session.activeOrganizationId;
  const [updated] = await db
    .update(sessionTable)
    .set({ activeChurchId: options.church.id, activeOrganizationId: options.church.organizationId })
    .where(
      and(
        eq(sessionTable.id, options.session.id),
        previous
          ? eq(sessionTable.activeOrganizationId, previous)
          : isNull(sessionTable.activeOrganizationId),
      ),
    )
    .returning({ id: sessionTable.id });

  if (!updated) {
    throw new Error('The active organization changed');
  }

  revalidatePath('/dashboard', 'layout');
};

const requireChurchPermission = async (resource: string, action: 'read' | 'write') => {
  const church = await getActiveChurch();

  if (!(church && (await churchCan(resource, action)))) {
    throw new Error(`Not allowed to ${action} ${resource}`);
  }

  return church;
};

/**
 * Creates a church in the active organization and opens it.
 *
 * The creator administers it and the deployment's apps start switched on, so
 * a new church is usable before anybody visits its settings.
 * @param input Name and slug for the church.
 * @throws {Error} When no organization is active, or the member may not add churches to it.
 */
export const createChurchAction = async (input: { name: string; slug: string }) => {
  const session = await requireSession();
  const organizationId = session.session.activeOrganizationId;

  if (!organizationId) {
    throw new Error('No active organization');
  }

  if (!(await organizationCan('churches.settings', 'write'))) {
    throw new Error('Not allowed to add churches');
  }

  const { name, slug } = ChurchCreateValidation.parse(input);
  const church = await createChurch({
    db,
    organizationId,
    name,
    slug,
    creatorId: session.user.id,
    apps: appCatalog.apps,
  });

  await openChurch({ session: session.session, church });
};

/**
 * Opens an accessible church and its organization after checking the user’s current access.
 * @param input Church to open and the product app the user is leaving.
 * @param input.churchId Church to open in any organization the user belongs to.
 * @param input.appId Current product app, omitted on platform pages.
 * @returns The new landing page, or null to remain on a platform page.
 * @throws {Error} When membership or the active organization changed.
 */
export const setActiveChurchAction = async (input: { churchId: string; appId?: string }) => {
  const session = await requireSession();
  const church = await findChurchAccess({ db, churchId: input.churchId, userId: session.user.id });

  if (!church) {
    throw new Error('Church unavailable');
  }

  const landing = input.appId ? churchLanding(await getDashboardApps(church), input.appId) : null;
  await openChurch({ session: session.session, church });
  return landing;
};

/**
 * Switches one app on or off for the active church.
 * @param input App to switch and the state to leave it in.
 * @param input.churchId Church shown in the tab making the request.
 * @param input.appId App to switch.
 * @param input.enabled Whether the church runs the app.
 * @throws {Error} When the role may not administer this church's apps, or the session's active church no longer matches `churchId`.
 */
export const setChurchAppAction = async (input: {
  churchId: string;
  appId: string;
  enabled: boolean;
}) => {
  const church = await requireChurchPermission('churches.apps', 'write');

  if (church.id !== input.churchId) {
    throw new Error('This church is no longer active');
  }

  const session = await requireSession();

  await setChurchApp({
    db,
    catalog: appCatalog,
    churchId: church.id,
    appId: input.appId,
    enabled: input.enabled,
    actorId: session.user.id,
  });

  revalidatePath('/dashboard', 'layout');
};

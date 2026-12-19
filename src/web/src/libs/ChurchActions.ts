'use server';

import { createChurch, setChurchApp } from '@sundae/app-churches/queries';
import { ChurchCreateValidation } from '@sundae/app-churches/validations';
import { sessionTable } from '@sundae/app-users/db';
import { eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { churchCan, getActiveChurch } from '@/libs/ActiveChurch';
import { appCatalog } from '@/libs/Apps';
import { auth } from '@/libs/Auth';
import { db } from '@/libs/DB';

const requireSession = async () => {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session) {
    throw new Error('Not signed in');
  }

  return session;
};

const openChurch = async (options: { sessionId: string; churchId: string }) => {
  await db
    .update(sessionTable)
    .set({ activeChurchId: options.churchId })
    .where(eq(sessionTable.id, options.sessionId));

  revalidatePath('/dashboard', 'layout');
};

/**
 * Requires a permission of the active organization.
 *
 * The check runs against the role the member holds there, built-in or custom,
 * so a tenant can grant this without handing out administration.
 * @param resource Resource key an app declared.
 * @param action Action to take on it.
 * @throws {Error} When the member's role does not allow it.
 */
const requireOrganizationPermission = async (resource: string, action: 'read' | 'write') => {
  const { success } = await auth.api.hasPermission({
    headers: await headers(),
    body: { permissions: { [resource]: [action] } },
  });

  if (!success) {
    throw new Error(`Not allowed to ${action} ${resource}`);
  }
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

  await requireOrganizationPermission('churches.settings', 'write');

  const { name, slug } = ChurchCreateValidation.parse(input);
  const church = await createChurch({
    db,
    organizationId,
    name,
    slug,
    creatorId: session.user.id,
    apps: appCatalog.apps,
  });

  await openChurch({ sessionId: session.session.id, churchId: church.id });
};

/**
 * Opens a church for the current session.
 *
 * Only the identifier is stored; membership is checked on each request, so a
 * stale choice grants nothing.
 * @param churchId Church to open.
 */
export const setActiveChurchAction = async (churchId: string) => {
  const session = await requireSession();

  await openChurch({ sessionId: session.session.id, churchId });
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

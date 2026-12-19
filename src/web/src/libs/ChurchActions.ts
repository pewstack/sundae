'use server';

import { sundaeConfig } from '@sundae/config';
import { createChurch } from '@sundae/libs/churches';
import { memberSchema, sessionSchema } from '@sundae/libs/db';
import { setChurchApp } from '@sundae/libs/registry/store';
import { ChurchCreateValidation } from '@sundae/libs/validations';
import { and, eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { getActiveChurch, managesChurch } from '@/libs/ActiveChurch';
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
    .update(sessionSchema)
    .set({ activeChurchId: options.churchId })
    .where(eq(sessionSchema.id, options.sessionId));

  revalidatePath('/dashboard', 'layout');
};

const requireManagedChurch = async () => {
  const church = await getActiveChurch();

  if (!(church && managesChurch(church.role))) {
    throw new Error('Not allowed to manage this church');
  }

  return church;
};

const requireOrganizationMembership = async (options: {
  organizationId: string;
  userId: string;
}) => {
  const [membership] = await db
    .select({ id: memberSchema.id })
    .from(memberSchema)
    .where(
      and(
        eq(memberSchema.organizationId, options.organizationId),
        eq(memberSchema.userId, options.userId),
      ),
    )
    .limit(1);

  if (!membership) {
    throw new Error('Not a member of this organization');
  }
};

/**
 * Creates a church in the active organization and opens it.
 *
 * The creator becomes its owner and the deployment's apps start switched on,
 * so a new church is usable before anybody visits its settings.
 * @param input Name and slug for the church.
 */
export const createChurchAction = async (input: { name: string; slug: string }) => {
  const session = await requireSession();
  const organizationId = session.session.activeOrganizationId;

  if (!organizationId) {
    throw new Error('No active organization');
  }

  await requireOrganizationMembership({ organizationId, userId: session.user.id });

  const { name, slug } = ChurchCreateValidation.parse(input);
  const church = await createChurch({
    db,
    organizationId,
    name,
    slug,
    ownerId: session.user.id,
    appIds: sundaeConfig.apps,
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
 * @throws {Error} When the session's active church no longer matches `churchId`.
 */
export const setChurchAppAction = async (input: {
  churchId: string;
  appId: string;
  enabled: boolean;
}) => {
  const church = await requireManagedChurch();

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

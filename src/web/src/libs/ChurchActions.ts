'use server';

import type { ChurchResult } from '@sundae/app-churches/contracts';
import {
  createChurch,
  findChurchAccess,
  getChurchPreferences,
  setChurchApp,
  setChurchTimezone,
  updateChurch,
} from '@sundae/app-churches/queries';
import { churchLogoKey } from '@sundae/app-churches/storage';
import { ChurchCreateValidation } from '@sundae/app-churches/validations';
import { churchesSection } from '@/libs/AppMenus';
import { appCatalog } from '@/libs/Apps';
import { getSession } from '@/libs/Auth';
import type { ChurchTarget } from '@/libs/ChurchApps';
import { getDashboardApps, requireChurchWrite } from '@/libs/ChurchApps';
import { revalidateDashboard } from '@/libs/DashboardContext';
import { churchLanding } from '@/libs/DashboardNavigation';
import { churchPath, organizationPath } from '@/libs/DashboardPaths';
import { db } from '@/libs/DB';
import { redirect } from '@/libs/I18nNavigation';
import { discardLogo, storeLogo } from '@/libs/LogoStorage';
import { organizationPermissions } from '@/libs/OrganizationPermissions';
import { toStorageKey } from '@/libs/StoragePaths';
import { rememberWorkspace } from '@/libs/WorkspaceSelection';

const requireSession = async () => {
  const session = await getSession();
  if (!session) {
    throw new Error('Not signed in');
  }
  return session;
};

/**
 * Creates a church in the organization shown in this tab.
 * @param context - Route context.
 * @param context.organizationId - Organization shown in the church list.
 * @param context.locale - Locale to preserve after creation.
 * @param context.onboarding - Opens app selection after the first church is ready.
 * @param input - New church details.
 * @param input.name - Church name.
 * @returns A redirect to the new church’s settings or the scoped list.
 * @throws {Error} When the member cannot create a church.
 */
export async function createChurchAction(
  context: { organizationId: string | null; locale: string; onboarding?: boolean },
  input: { name: string },
) {
  const { organizationId, locale } = context;
  const session = await requireSession();
  if (
    !organizationId ||
    !(await organizationPermissions(organizationId).can('churches.settings', 'write'))
  ) {
    throw new Error('Not allowed to add churches');
  }
  const { name } = ChurchCreateValidation.parse(input);
  const church = await createChurch({
    db,
    organizationId,
    name,
    creatorId: session.user.id,
    apps: appCatalog.apps,
  });

  const { root } = await rememberWorkspace({
    userId: session.user.id,
    organizationId: church.organizationId,
    church,
  });
  revalidateDashboard();
  const section = context.onboarding
    ? `${churchesSection.path}/${church.id}`
    : churchesSection.path;
  return redirect({ href: organizationPath(root, section), locale });
}

/**
 * Verifies the selection before remembering it and returning a destination for this tab.
 * @param input - Requested switch.
 * @param input.churchId - Church to open.
 * @param input.appId - Current product app, if any.
 * @returns The new church's workspace, without the old record or filters.
 * @throws {Error} When the church is unavailable.
 */
export async function setActiveChurchAction(input: { churchId: string; appId?: string }) {
  const session = await requireSession();
  const church = await findChurchAccess({ db, churchId: input.churchId, userId: session.user.id });
  if (!church) {
    throw new Error('Church unavailable');
  }

  const { landing } = await rememberWorkspace({
    userId: session.user.id,
    organizationId: church.organizationId,
    church,
  });
  const app = input.appId && churchLanding(await getDashboardApps(church), input.appId);
  return app ? churchPath(landing, app) : landing;
}

/**
 * Saves the church settings form.
 *
 * A chosen logo has to reach storage before the row can point at it: the
 * browser sends the picture, never a key, so the object can only land under
 * the church it belongs to. The object the save replaces is dropped once the
 * row no longer points at it, and a newly written one is dropped again if the
 * save itself fails.
 * @param target - Church being edited.
 * @param input - The settings as the form holds them.
 * @param input.name - Church name.
 * @param input.logo - A newly chosen image as a data URL, the path the stored one is served from, or `null`.
 * @returns Nothing on success, or the error code the UI reacts to.
 * @throws {Error} When the caller may not update this church.
 */
export async function updateChurchAction(
  target: ChurchTarget,
  input: { name: string; logo: string | null },
): Promise<ChurchResult> {
  const { name } = ChurchCreateValidation.parse(input);
  const church = await requireChurchWrite(target, 'churches.settings');
  const stored = await getChurchPreferences({ db, churchId: church.id });

  const uploaded = await storeLogo({
    buildKey: (fileName) =>
      churchLogoKey({
        organizationId: church.organizationId,
        churchId: church.id,
        name: fileName,
      }),
    value: toStorageKey(input.logo),
  });
  if (uploaded.error) {
    return { error: { code: uploaded.error } };
  }

  const logo = uploaded.key;
  const replaced = logo === stored?.logo ? null : (stored?.logo ?? null);

  try {
    await updateChurch({ db, churchId: church.id, name, logo });
  } catch (error) {
    // Nothing points at what was just written, so leave no object behind.
    if (logo !== stored?.logo) {
      await discardLogo(logo);
    }
    throw error;
  }

  await discardLogo(replaced);
  revalidateDashboard();
  return {};
}

export async function setChurchTimezoneAction(target: ChurchTarget, timezone: string) {
  const church = await requireChurchWrite(target, 'churches.settings');
  await setChurchTimezone({
    db,
    organizationId: church.organizationId,
    churchId: church.id,
    timezone,
  });
  revalidateDashboard();
}

export async function setChurchAppAction(
  target: ChurchTarget,
  input: {
    churchId: string;
    appId: string;
    enabled: boolean;
  },
) {
  if (target.churchId !== input.churchId) {
    throw new Error('Church unavailable');
  }
  const church = await requireChurchWrite(target, 'churches.apps');
  const session = await requireSession();
  await setChurchApp({
    db,
    catalog: appCatalog,
    churchId: church.id,
    appId: input.appId,
    enabled: input.enabled,
    actorId: session.user.id,
  });

  revalidateDashboard();
}

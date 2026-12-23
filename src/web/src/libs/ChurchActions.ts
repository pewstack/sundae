'use server';

import {
  createChurch,
  findChurchAccess,
  getChurchPreferences,
  setChurchApp,
  updateChurch,
} from '@sundae/app-churches/queries';
import { ChurchCreateValidation } from '@sundae/app-churches/validations';
import { churchesSection } from '@/libs/AppMenus';
import { appCatalog } from '@/libs/Apps';
import { getSession } from '@/libs/Auth';
import type { ChurchTarget } from '@/libs/ChurchApps';
import { getDashboardApps, requireChurchWrite } from '@/libs/ChurchApps';
import { discardChurchLogo, storeChurchLogo } from '@/libs/ChurchLogoStorage';
import { revalidateDashboard } from '@/libs/DashboardContext';
import { churchLanding } from '@/libs/DashboardNavigation';
import { churchPath, organizationPath } from '@/libs/DashboardPaths';
import { db } from '@/libs/DB';
import { redirect } from '@/libs/I18nNavigation';
import { organizationPermissions } from '@/libs/OrganizationPermissions';
import { imageValue } from '@/libs/StoragePaths';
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
 * @param context Route context.
 * @param context.organizationId Organization shown in the church list.
 * @param context.locale Locale to preserve after creation.
 * @param context.onboarding Opens app selection after the first church is ready.
 * @param input New church details.
 * @param input.name Church name.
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
 * @param input Requested switch.
 * @param input.churchId Church to open.
 * @param input.appId Current product app, if any.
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

export async function updateChurchAction(
  target: ChurchTarget,
  input: { name: string; logo: string | null },
) {
  const { name } = ChurchCreateValidation.parse(input);
  const church = await requireChurchWrite(target, 'churches.settings');
  const stored = await getChurchPreferences({ db, churchId: church.id });

  const logo = await storeChurchLogo({
    organizationId: church.organizationId,
    churchId: church.id,
    value: imageValue(input.logo),
  });
  await updateChurch({ db, churchId: church.id, name, logo });
  if (logo !== stored?.logo) {
    await discardChurchLogo(stored?.logo ?? null);
  }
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

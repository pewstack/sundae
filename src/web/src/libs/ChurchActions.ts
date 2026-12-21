'use server';

import {
  createChurch,
  findChurchAccess,
  setChurchApp,
  setChurchTimezone,
} from '@sundae/app-churches/queries';
import { ChurchCreateValidation } from '@sundae/app-churches/validations';
import { appMenus, churchesSection } from '@/libs/AppMenus';
import { appCatalog } from '@/libs/Apps';
import { getSession } from '@/libs/Auth';
import type { ChurchTarget } from '@/libs/ChurchApps';
import { getDashboardApps, requireChurchWrite } from '@/libs/ChurchApps';
import { revalidateDashboard } from '@/libs/DashboardContext';
import { churchLanding } from '@/libs/DashboardNavigation';
import { workspacePath } from '@/libs/DashboardPaths';
import { db } from '@/libs/DB';
import { redirect } from '@/libs/I18nNavigation';
import { organizationPermissions } from '@/libs/OrganizationPermissions';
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

  const root = await rememberWorkspace({
    userId: session.user.id,
    organizationId: church.organizationId,
    church,
  });
  revalidateDashboard();
  const section = context.onboarding
    ? `${churchesSection.path}/${church.id}`
    : churchesSection.path;
  return redirect({ href: workspacePath(root, section), locale });
}

/**
 * Verifies the selection before remembering it and returning a destination for this tab.
 * @param input Requested switch.
 * @param input.churchId Church to open.
 * @param input.appId Current product app, if any.
 * @param input.section Current organization section, if any.
 * @param input.details Whether to open the new church's settings.
 * @returns The scoped destination without the old record or filters.
 * @throws {Error} When the church is unavailable.
 */
export async function setActiveChurchAction(input: {
  churchId: string;
  appId?: string;
  section?: string;
  details?: boolean;
}) {
  const session = await requireSession();
  const church = await findChurchAccess({ db, churchId: input.churchId, userId: session.user.id });
  if (!church) {
    throw new Error('Church unavailable');
  }

  const root = await rememberWorkspace({
    userId: session.user.id,
    organizationId: church.organizationId,
    church,
  });
  if (input.appId) {
    return workspacePath(root, churchLanding(await getDashboardApps(church), input.appId));
  }
  if (input.details) {
    return workspacePath(root, `${churchesSection.path}/${church.id}`);
  }
  const section = appMenus.organizations.sections.find((item) => item.id === input.section);
  return workspacePath(root, section?.path ?? appMenus.organizations.path);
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

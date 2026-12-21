import type { PlannerActions, PlannerView } from '@sundae/app-planner/contracts';
import { plannerApp } from '@sundae/app-planner/definition';
import { changePlanner, readPlanner } from '@sundae/app-planner/queries';
import { allows } from '@sundae/libs/registry';
import { revalidatePath } from 'next/cache';
import { notFound } from 'next/navigation';
import { appRuntime } from '@/libs/AppRuntime';
import { appCatalog } from '@/libs/Apps';
import { getSession } from '@/libs/Auth';
import { getChurchSettings } from '@/libs/ChurchApps';
import type { DashboardParams } from '@/libs/DashboardContext';
import { getDashboardSession, getWorkspace } from '@/libs/DashboardContext';

type Target = DashboardParams & { userId: string; organizationId: string; churchId: string };

// Bind IDs on the server and re-resolve the original slugs, account and grants per request.
async function resolveAccess(target: Target) {
  const session = await getSession();
  if (!appCatalog.offers(plannerApp.id) || session?.user.id !== target.userId) {
    return null;
  }
  const { church } = await getWorkspace(target);
  if (church?.id !== target.churchId || church.organizationId !== target.organizationId) {
    return null;
  }
  const settings = await getChurchSettings(target);
  const resource = plannerApp.permissions[0].key;
  if (
    !settings?.apps.some((app) => app.id === plannerApp.id) ||
    !allows(settings.permissions, { [resource]: ['read'] })
  ) {
    return null;
  }
  return {
    db: appRuntime.db,
    churchId: church.id,
    canEdit: allows(settings.permissions, { [resource]: ['write'] }),
  };
}

export async function getPlannerAccess(params: DashboardParams, view?: PlannerView | 'templates') {
  const { church } = await getWorkspace(params);
  const session = await getDashboardSession(params.locale);
  if (!church) {
    notFound();
  }
  const target = {
    ...params,
    userId: session.user.id,
    organizationId: church.organizationId,
    churchId: church.id,
  };
  const access = await resolveAccess(target);
  if (!access) {
    notFound();
  }
  const snapshot = await readPlanner({ ...access, view });
  if (!snapshot) {
    notFound();
  }
  const { canEdit } = access;
  const actions: PlannerActions = {
    change: async (change) => {
      'use server';
      const current = await resolveAccess(target);
      if (!current?.canEdit) {
        return 'unavailable';
      }
      try {
        const status = await changePlanner({ ...current, change });
        if (status === 'ok') {
          revalidatePath(
            '/[locale]/(auth)/(dashboard)/[organizationSlug]/[churchSlug]/planner',
            'layout',
          );
        }
        return status;
      } catch {
        // Query parameters can include private planning notes.
        appRuntime.logger.error('Planner change failed');
        return 'failed';
      }
    },
    verify: async () => {
      'use server';
      const current = await resolveAccess(target);
      return Boolean(current && (!canEdit || current.canEdit));
    },
  };
  return { actions, canEdit, snapshot, churchName: church.name };
}

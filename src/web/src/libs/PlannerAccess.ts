import type { ChangePlan, SaveServiceType } from '@sundae/app-planner/contracts';
import { plannerApp } from '@sundae/app-planner/definition';
import {
  changePlan,
  readServices,
  readServiceTypes,
  saveServiceType,
} from '@sundae/app-planner/queries';
import { notFound } from 'next/navigation';
import { appCatalog } from '@/libs/Apps';
import { getSession } from '@/libs/Auth';
import type { DashboardParams } from '@/libs/DashboardContext';
import { getDashboardSession, getWorkspace, revalidateDashboard } from '@/libs/DashboardContext';
import { db } from '@/libs/DB';

async function plannerTarget(params: DashboardParams) {
  if (!appCatalog.offers(plannerApp.id)) {
    notFound();
  }
  const { church } = await getWorkspace(params);
  const { user } = await getDashboardSession(params.locale);
  if (!church) {
    notFound();
  }
  const target = { organizationId: church.organizationId, churchId: church.id, userId: user.id };
  return { churchName: church.name, target };
}

async function currentTarget(
  params: DashboardParams,
  target: Awaited<ReturnType<typeof plannerTarget>>['target'],
) {
  const session = await getSession();
  if (!appCatalog.offers(plannerApp.id) || session?.user.id !== target.userId) {
    return false;
  }
  const { church } = await getWorkspace(params);
  return church?.id === target.churchId && church.organizationId === target.organizationId;
}

export async function getPlannerAccess(params: DashboardParams) {
  const { churchName, target } = await plannerTarget(params);
  const snapshot = await readServiceTypes({ db, ...target });
  if (!snapshot) {
    notFound();
  }

  const onSave: SaveServiceType = async (input) => {
    'use server';
    if (!(await currentTarget(params, target))) {
      return 'unavailable';
    }
    const result = await saveServiceType({ db, ...target }, input);
    if (result === 'ok') {
      revalidateDashboard();
    }
    return result;
  };
  return { churchName, snapshot, onSave };
}

export async function getServicesAccess(
  params: DashboardParams,
  query: Record<string, string | string[] | undefined>,
) {
  const { churchName, target } = await plannerTarget(params);
  const snapshot = await readServices(
    { db, ...target },
    {
      tab: query.tab,
      layout: query.layout,
      page: query.page,
      day: query.day,
      serviceTypeId: query.type,
      plan: query.plan,
    },
  );
  if (!snapshot) {
    notFound();
  }

  const onChange: ChangePlan = async (change) => {
    'use server';
    if (!(await currentTarget(params, target))) {
      return 'unavailable';
    }
    return await changePlan({ db, ...target }, change);
  };
  return { churchName, snapshot, onChange };
}

import type { SaveServiceType } from '@sundae/app-planner/contracts';
import { plannerApp } from '@sundae/app-planner/definition';
import { readServiceTypes, saveServiceType } from '@sundae/app-planner/queries';
import { notFound } from 'next/navigation';
import { appCatalog } from '@/libs/Apps';
import { getSession } from '@/libs/Auth';
import type { DashboardParams } from '@/libs/DashboardContext';
import { getDashboardSession, getWorkspace, revalidateDashboard } from '@/libs/DashboardContext';
import { db } from '@/libs/DB';

export async function getPlannerAccess(params: DashboardParams) {
  if (!appCatalog.offers(plannerApp.id)) {
    notFound();
  }
  const { church } = await getWorkspace(params);
  const { user } = await getDashboardSession(params.locale);
  if (!church) {
    notFound();
  }
  const target = { organizationId: church.organizationId, churchId: church.id, userId: user.id };
  const snapshot = await readServiceTypes({ db, ...target });
  if (!snapshot) {
    notFound();
  }

  const onSave: SaveServiceType = async (input) => {
    'use server';
    const session = await getSession();
    if (!appCatalog.offers(plannerApp.id) || session?.user.id !== target.userId) {
      return 'unavailable';
    }
    const { church: current } = await getWorkspace(params);
    if (current?.id !== target.churchId || current.organizationId !== target.organizationId) {
      return 'unavailable';
    }
    const result = await saveServiceType({ db, ...target }, input);
    if (result === 'ok') {
      revalidateDashboard();
    }
    return result;
  };
  return { churchName: church.name, snapshot, onSave };
}

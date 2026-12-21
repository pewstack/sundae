import type { PlannerView } from '@sundae/app-planner/contracts';

export function plannerView(params: Record<string, string | string[] | undefined>): PlannerView {
  const page = Number(params.page);
  return {
    tab: params.tab === 'past' || params.tab === 'archived' ? params.tab : 'upcoming',
    page: Number.isSafeInteger(page) && page > 0 ? page - 1 : 0,
    serviceTypeId: typeof params.type === 'string' ? params.type : undefined,
    plan: typeof params.plan === 'string' ? params.plan : undefined,
  };
}

export function plannerPath(path: string, view: PlannerView) {
  const params = new URLSearchParams();
  if (view.tab !== 'upcoming') {
    params.set('tab', view.tab);
  }
  if (view.serviceTypeId) {
    params.set('type', view.serviceTypeId);
  }
  if (view.page) {
    params.set('page', String(view.page + 1));
  }
  if (view.plan) {
    params.set('plan', view.plan);
  }
  return params.size ? `${path}?${params.toString()}` : path;
}

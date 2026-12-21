import type { PlannerView } from '@sundae/app-planner/contracts';

export function plannerView(params: Record<string, string | string[] | undefined>): PlannerView {
  const page = Number(params.page);
  const plan = typeof params.plan === 'string' ? params.plan : undefined;
  return {
    tab: params.tab === 'past' || params.tab === 'archived' ? params.tab : 'upcoming',
    page: Number.isSafeInteger(page) && page > 0 ? page - 1 : 0,
    serviceTypeId: typeof params.type === 'string' ? params.type : undefined,
    ...(params.published === '1' ? { published: true } : {}),
    plan,
    ...(plan && typeof params.service === 'string' ? { serviceId: params.service } : {}),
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
    if (view.serviceId) {
      params.set('service', view.serviceId);
    }
  }
  if (view.published) {
    params.set('published', '1');
  }
  return params.size ? `${path}?${params.toString()}` : path;
}

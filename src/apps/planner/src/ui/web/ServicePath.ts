import type { PlannerView } from '../../contracts';

export function servicePath(pathname: string, view: PlannerView) {
  const query = new URLSearchParams();
  if (view.plan) {
    query.set('plan', view.plan);
  }
  if (view.tab !== 'upcoming') {
    query.set('tab', view.tab);
  }
  if (view.layout === 'calendar') {
    query.set('layout', 'calendar');
    if (view.day) {
      query.set('day', view.day);
    }
  }
  if (view.serviceTypeId) {
    query.set('type', view.serviceTypeId);
  }
  if (view.page > 1) {
    query.set('page', String(view.page));
  }
  return query.size ? `${pathname}?${query}` : pathname;
}

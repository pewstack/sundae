import type { Overview, OverviewView, PlannerView } from '@sundae/app-planner/contracts';
import {
  overviewReturnSchema,
  overviewSchema,
  plannerViewSchema,
} from '@sundae/app-planner/validations/view';
import * as z from 'zod';

type Params = Record<string, string | string[] | undefined>;
export type FilterReference = { filterId?: string };
export type PlannerFilters = Pick<PlannerView, 'search'> & Pick<OverviewView, 'series' | 'season'>;
export type FilterNavigation = FilterReference & {
  saveFilters: (filters: PlannerFilters) => Promise<string | null>;
};

const reference = z.uuid();
const fields = plannerViewSchema.shape;

function listFilters(params: Params) {
  const filterId = reference.safeParse(params.filter).data;
  const layout = fields.layout.safeParse(params.layout).data;
  const month = fields.month.safeParse(params.month).data;
  const day = fields.day.safeParse(params.day).data;
  const groupId = fields.groupId.safeParse(params.group).data;
  const focusPlanId = fields.focusPlanId.safeParse(params.focus).data;
  return {
    ...(filterId && { filterId }),
    ...(layout && { layout }),
    ...(month && { month }),
    ...(day && { day }),
    ...(groupId && { groupId }),
    ...(focusPlanId && { focusPlanId }),
  };
}

function selection(params: Params) {
  const requested = fields.panel.safeParse(params.panel).data;
  const panel =
    (requested === 'teams' || requested === 'review') && params.published === '1'
      ? undefined
      : requested;
  const serviceId = fields.serviceId.safeParse(params.service).data;
  const scoped = params.service === undefined || serviceId;
  const itemId =
    scoped &&
    requested !== 'teams' &&
    requested !== 'review' &&
    requested !== 'live' &&
    fields.itemId.safeParse(params.item).data;
  const positionId =
    scoped && panel === 'teams' && fields.positionId.safeParse(params.position).data;
  return {
    ...(panel && { panel: panel === 'live' && !scoped ? ('order' as const) : panel }),
    ...(serviceId && { serviceId }),
    ...(itemId && { itemId }),
    ...(positionId && { positionId }),
  };
}

function overviewReturn(params: Params) {
  return overviewReturnSchema.safeParse({
    type: params.returnTo,
    ...(params.column && { column: params.column }),
    ...(params.layoutId && { layoutId: params.layoutId }),
    from: params.from,
    to: params.to,
    ...(params.overviewType && { serviceTypeId: params.overviewType }),
    ...(params.compare === '1' ? { compare: true } : {}),
  }).data;
}

export function plannerView(params: Params): PlannerView & FilterReference {
  const page = typeof params.page === 'string' ? Number(params.page) - 1 : 0;
  // Leave an invalid explicit plan for server validation. It must never select a different plan.
  const plan = Array.isArray(params.plan) ? '' : params.plan;
  const returnTo = plan && params.returnTo === 'overview' && overviewReturn(params);
  return {
    tab: fields.tab.safeParse(params.tab).data ?? 'upcoming',
    page: fields.page.safeParse(page).data ?? 0,
    ...(typeof params.type === 'string' && { serviceTypeId: params.type }),
    ...listFilters(params),
    ...(params.published === '1' ? { published: true } : {}),
    ...(plan !== undefined && { plan }),
    ...(plan && selection(params)),
    ...(returnTo && { returnTo }),
  };
}

export function overviewView(params: Params): OverviewView & FilterReference {
  const { from, to, type, compare } = params;
  const filterId = reference.safeParse(params.filter).data;
  const layoutId = reference.safeParse(params.layoutId).data;
  const column = overviewSchema.shape.column.safeParse(params.column).data;
  return {
    ...(column && { column }),
    ...(layoutId && { layoutId }),
    ...(filterId && { filterId }),
    from: typeof from === 'string' ? from : undefined,
    to: typeof to === 'string' ? to : undefined,
    serviceTypeId: typeof type === 'string' ? type : undefined,
    compare: compare === '1',
  };
}

function overviewFilters(view: OverviewView) {
  return {
    column: overviewSchema.shape.column.safeParse(view.column).data,
    layoutId: reference.safeParse(view.layoutId).data,
    from: view.from,
    to: view.to,
    compare: view.compare ? '1' : undefined,
  };
}

function withParams(path: string, values: Record<string, string | undefined>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value) {
      params.set(key, value);
    }
  }
  return params.size ? `${path}?${params.toString()}` : path;
}

export function overviewPath(path: string, view: OverviewView & FilterReference = {}) {
  return withParams(`${path}/overview`, {
    ...overviewFilters(view),
    type: view.serviceTypeId,
    filter: reference.safeParse(view.filterId).data,
  });
}

export function plannerPath(path: string, view: PlannerView & FilterReference) {
  const back = view.plan && fields.returnTo.safeParse(view.returnTo).data;
  const published = view.published ? '1' : undefined;
  const target = selection({
    panel: view.panel,
    service: view.serviceId,
    item: view.itemId,
    position: view.positionId,
    published,
  });
  return withParams(path, {
    layout: fields.layout.safeParse(view.layout).data,
    tab: view.tab === 'upcoming' ? undefined : view.tab,
    type: view.serviceTypeId,
    page: view.page ? String(view.page + 1) : undefined,
    filter: reference.safeParse(view.filterId).data,
    month: fields.month.safeParse(view.month).data,
    day: fields.day.safeParse(view.day).data,
    group: fields.groupId.safeParse(view.groupId).data,
    focus: fields.focusPlanId.safeParse(view.focusPlanId).data,
    ...(view.plan && {
      plan: view.plan,
      service: target.serviceId,
      panel: target.panel,
      item: target.itemId,
      position: target.positionId,
    }),
    published,
    ...(back && {
      returnTo: back.type,
      overviewType: back.serviceTypeId,
      ...overviewFilters(back),
    }),
  });
}

export function overviewLinks(
  path: string,
  options: FilterReference & {
    overview: Pick<Overview, 'period' | 'compare'>;
    view?: OverviewView;
  },
) {
  const { period, compare } = options.overview;
  const { filterId } = options;
  const column = options.view?.column;
  const layoutId = options.view?.layoutId;
  return {
    planLink: (view: PlannerView) =>
      plannerPath(path, {
        ...view,
        filterId,
        returnTo: view.returnTo ?? { type: 'overview', ...period, compare, column, layoutId },
      }),
    columnPath: (id: string) =>
      overviewPath(path, { ...period, compare, filterId, column: id, layoutId }),
  };
}

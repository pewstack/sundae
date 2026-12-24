import type { Overview, OverviewView, Period, PlannerView } from '@sundae/app-planner/contracts';
import {
  overviewReturnSchema,
  overviewSchema,
  plannerViewSchema,
} from '@sundae/app-planner/validations/view';

type Params = Record<string, string | string[] | undefined>;
const fields = plannerViewSchema.shape;

function listFilters(params: Params) {
  const search = fields.search.safeParse(params.q).data;
  const month = fields.month.safeParse(params.month).data;
  const day = fields.day.safeParse(params.day).data;
  const groupId = fields.groupId.safeParse(params.group).data;
  const focusPlanId = fields.focusPlanId.safeParse(params.focus).data;
  return {
    ...(search && { search }),
    ...(month && { month }),
    ...(day && { day }),
    ...(groupId && { groupId }),
    ...(focusPlanId && { focusPlanId }),
  };
}

function selection(params: Params) {
  const requested = fields.panel.safeParse(params.panel).data;
  const panel = requested === 'teams' && params.published === '1' ? undefined : requested;
  const serviceId = fields.serviceId.safeParse(params.service).data;
  const scoped = params.service === undefined || serviceId;
  const itemId = scoped && requested !== 'teams' && fields.itemId.safeParse(params.item).data;
  const positionId =
    scoped && panel === 'teams' && fields.positionId.safeParse(params.position).data;
  return {
    ...(panel && { panel }),
    ...(serviceId && { serviceId }),
    ...(itemId && { itemId }),
    ...(positionId && { positionId }),
  };
}

function overviewReturn(params: Params) {
  return overviewReturnSchema.safeParse({
    type: params.returnTo,
    ...(params.column && { column: params.column }),
    from: params.from,
    to: params.to,
    ...(params.overviewType && { serviceTypeId: params.overviewType }),
    ...(params.series && { series: params.series }),
    ...(params.season && { season: params.season }),
    ...(params.compare === '1' ? { compare: true } : {}),
  }).data;
}

export function plannerView(params: Params): PlannerView {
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

export function overviewView(params: Params): OverviewView {
  const { from, to, type, compare, series, season } = params;
  const column = overviewSchema.shape.column.safeParse(params.column).data;
  return {
    ...(column && { column }),
    from: typeof from === 'string' ? from : undefined,
    to: typeof to === 'string' ? to : undefined,
    serviceTypeId: typeof type === 'string' ? type : undefined,
    compare: compare === '1',
    series: overviewSchema.shape.series.safeParse(series).data,
    season: overviewSchema.shape.season.safeParse(season).data,
  };
}

function overviewFilters(view: OverviewView) {
  return {
    column: overviewSchema.shape.column.safeParse(view.column).data,
    from: view.from,
    to: view.to,
    compare: view.compare ? '1' : undefined,
    series: overviewSchema.shape.series.safeParse(view.series).data,
    season: overviewSchema.shape.season.safeParse(view.season).data,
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

export function overviewPath(path: string, view: OverviewView = {}) {
  return withParams(`${path}/overview`, { ...overviewFilters(view), type: view.serviceTypeId });
}

export function plannerPath(path: string, view: PlannerView) {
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
    tab: view.tab === 'upcoming' ? undefined : view.tab,
    type: view.serviceTypeId,
    page: view.page ? String(view.page + 1) : undefined,
    q: fields.search.safeParse(view.search).data,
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
  options: { overview: Pick<Overview, 'period' | 'compare'>; view?: OverviewView },
) {
  const { period, compare } = options.overview;
  const { series, season, column } = options.view ?? {};
  return {
    planLink: (view: PlannerView) =>
      plannerPath(path, {
        ...view,
        returnTo: view.returnTo ?? { type: 'overview', ...period, compare, series, season, column },
      }),
    columnPath: (id: string) =>
      overviewPath(path, { ...period, compare, series, season, column: id }),
    periodPath: (
      next: Period,
      comparing: boolean,
      filters: Pick<OverviewView, 'series' | 'season'> | undefined = options.view,
    ) =>
      overviewPath(path, {
        ...next,
        compare: comparing,
        series: filters?.series,
        season: filters?.season,
      }),
  };
}

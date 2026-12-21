export type ServiceType = {
  id: string;
  version: number;
  name: string;
  venue: string;
  timezone: string;
  time: string;
};

export type PlanTime = {
  id: string;
  kind: 'service' | 'rehearsal' | 'arrival';
  dayOffset: number;
  time: string;
  label: string;
};

export type PlanEdit = {
  id: string;
  version: number;
  serviceTypeId: string;
  date: string;
  timezone: string;
  title: string;
  theme: string;
  scripture: string;
  venue: string;
  notes: string;
  times: PlanTime[];
};

export type Plan = PlanEdit & { cancelled: boolean; archived: boolean };
export type PlanSummary = Pick<
  Plan,
  'id' | 'date' | 'serviceTypeId' | 'title' | 'theme' | 'cancelled'
> & {
  services: string[];
};

export type PlannerView = {
  tab: 'upcoming' | 'past' | 'archived';
  serviceTypeId?: string;
  plan?: string;
  page: number;
};

export type PlannerSnapshot = {
  types: ServiceType[];
  timezone: string;
  plans: PlanSummary[];
  active?: Plan;
  hasNext: boolean;
};

type Target = Pick<Plan, 'id' | 'version'>;

export type PlannerChange =
  | { type: 'serviceType'; serviceType: ServiceType }
  | { type: 'plan'; plan: PlanEdit }
  | (Target & { type: 'copy'; date: string; newId: string })
  | (Target & { type: 'archive'; archived: boolean })
  | (Target & { type: 'cancel'; cancelled: boolean });

export type PlannerResult =
  | 'ok'
  | 'conflict'
  | 'duplicate_type'
  | 'invalid'
  | 'invalid_time'
  | 'unavailable'
  | 'failed';

export type PlannerActions = {
  change: (change: PlannerChange) => Promise<PlannerResult>;
  verify: () => Promise<boolean>;
};

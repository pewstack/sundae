export type ServiceType = {
  id: string;
  version: number;
  name: string;
  venue: string;
  timezone: string;
  time: string;
};

export type ServiceTypesSnapshot = {
  timezone: string;
  types: ServiceType[];
  canEdit: boolean;
};

export type SaveServiceType = (
  serviceType: ServiceType,
) => Promise<'ok' | 'duplicate_type' | 'invalid' | 'conflict' | 'unavailable'>;

export type PlanTime = {
  id: string;
  kind: 'service' | 'rehearsal' | 'arrival' | 'setup' | 'teardown';
  dayOffset: number;
  minutes?: number;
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
  series?: string;
  season?: string;
  speaker?: string;
  worshipLeader?: string;
  scripture: string;
  venue: string;
  notes: string;
  times: PlanTime[];
};

export type PlannerView = {
  tab: 'upcoming' | 'past' | 'archived';
  layout: 'agenda' | 'calendar';
  page: number;
  serviceTypeId?: string;
  day?: string;
  plan?: string;
};

export type PlanSummary = Pick<
  PlanEdit,
  'id' | 'date' | 'title' | 'venue' | 'timezone' | 'series'
> & {
  serviceName: string;
  starts: string[];
};

export type ServicePlan = {
  details: PlanEdit;
  serviceName: string;
  archived: boolean;
};

export type AgendaEntry = Pick<PlanTime, 'id' | 'kind' | 'time' | 'label'> & {
  planId: string;
  date: string;
  title: string;
  venue: string;
  timezone: string;
  serviceName: string;
};

export type PlanCalendar = {
  month: string;
  day: string;
  markers: string[];
  agenda: AgendaEntry[];
};

export type PlanType = Pick<ServiceType, 'id' | 'name'> & {
  defaults?: Pick<ServiceType, 'venue' | 'time' | 'timezone'>;
};

export type ServicesSnapshot = {
  timezone: string;
  types: PlanType[];
  canEditTypes: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canArchive: boolean;
  canViewArchives: boolean;
  view: PlannerView;
  plans: PlanSummary[];
  hasNext: boolean;
  calendar?: PlanCalendar;
  selected?: ServicePlan;
};

export type PlanChange =
  | { type: 'plan'; plan: PlanEdit }
  | { type: 'archive'; id: string; version: number; archived: boolean };

export type PlanResult =
  | 'ok'
  | 'conflict'
  | 'invalid_plan'
  | 'invalid_time'
  | 'failed'
  | 'unavailable';
export type ChangePlan = (change: PlanChange) => Promise<PlanResult>;

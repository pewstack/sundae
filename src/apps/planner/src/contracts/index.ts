import type {
  CollectionChoice,
  PreferenceEdit,
  Preferences,
  Song,
  SongsActions,
} from '@sundae/app-songs/contracts';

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

export type OrderItem = {
  id: string;
  section: 'before' | 'during' | 'after';
  kind: 'heading' | 'general' | 'reading' | 'song' | 'placeholder';
  title: string;
  key: string;
  /** An immutable Songs revision identifies both song and arrangement. */
  revisionId?: string;
  leader: string;
  positionId?: string;
  duration: number; // Elapsed seconds.
  cue: string;
  notes: string;
  music: string;
  technical: string;
  serviceIds: string[] | null; // Null includes future service times too.
};

export type ServiceOrder = {
  targetMinutes: number | null;
  items: OrderItem[];
};

export type Plan = PlanEdit & {
  cancelled: boolean;
  archived: boolean;
  order: ServiceOrder;
  starts: Record<string, number>;
};

export type PlanDifference =
  | { kind: 'first' | 'reordered' | 'target_changed' }
  | {
      kind: 'details';
      fields: (
        | 'service_type'
        | 'date'
        | 'timezone'
        | 'title'
        | 'theme'
        | 'series'
        | 'season'
        | 'speaker'
        | 'worshipLeader'
        | 'venue'
        | 'scripture'
        | 'notes'
        | 'schedule'
      )[];
    }
  | {
      kind: 'added' | 'removed' | 'revised' | 'updated';
      position: number;
      title: string;
    }
  | {
      kind: 'key_changed';
      position: number;
      title: string;
      from: string;
      to: string;
    };

export type Publication = {
  author: string;
  publishedAt: string;
  serviceName: string;
  changes: PlanDifference[];
};

export type TemplateSummary = {
  id: string;
  name: string;
  serviceTypeId: string;
  venue: string;
  timezone: string;
  services: string[];
  count: number;
};

export type PlanSummary = Pick<
  Plan,
  'id' | 'date' | 'serviceTypeId' | 'title' | 'theme' | 'cancelled'
> & {
  services: string[];
  serviceName?: string;
};

export type PlannerView = {
  tab: 'upcoming' | 'past' | 'archived';
  serviceTypeId?: string;
  plan?: string;
  published?: boolean;
  page: number;
};

export type PlannerSnapshot = {
  types: ServiceType[];
  timezone: string;
  plans: PlanSummary[];
  active?: Plan;
  leaders?: LeaderChoice[];
  team?: Team;
  publication?: Publication;
  pendingChanges?: PlanDifference[];
  templates?: TemplateSummary[];
  hasNext: boolean;
};

type Target = Pick<Plan, 'id' | 'version'>;

export type PlanSource = Target & { source: 'draft' | 'published' };

export type PlannerChange =
  | (Target & { type: 'publish'; serviceTypeVersion: number; reviewedLeaders?: string[] })
  | { type: 'serviceType'; serviceType: ServiceType }
  | { type: 'plan'; plan: PlanEdit }
  | (Target & { type: 'appendSong'; revisionId: string; key: string })
  | (Target & {
      type: 'importCollection';
      collectionId: string;
      collectionVersion: number;
    })
  | (Target & { type: 'order'; order: ServiceOrder })
  | (Target & { type: 'saveTemplate'; name: string })
  | { type: 'useTemplate'; id: string; date: string; newId: string }
  | (Target & { type: 'copy'; date: string; newId: string })
  | (Target & { type: 'archive'; archived: boolean })
  | (Target & { type: 'cancel'; cancelled: boolean });

export type PlannerResult =
  | 'ok'
  | 'conflict'
  | 'duplicate_type'
  | 'copy_mismatch'
  | 'invalid_range'
  | 'duplicate_template'
  | 'service_in_use'
  | 'position_in_use'
  | 'schedule_locked'
  | 'invalid_order'
  | 'invalid_chart'
  | 'collection_unavailable'
  | 'collection_limit'
  | 'invalid'
  | 'invalid_time'
  | 'unavailable'
  | 'failed';

export type SongDestination = Target &
  Pick<Plan, 'date' | 'title'> & { time: string; service: string };

export type SongPlanActions = {
  plans: () => Promise<SongDestination[] | null>;
  append: (change: Extract<PlannerChange, { type: 'appendSong' }>) => Promise<PlannerResult>;
};

export type PlanMusic = { charts: Song[]; preferences: Preferences };

export type MusicActions = {
  lookup: SongsActions['lookup'];
  collections: () => Promise<CollectionChoice[] | null>;
  rehearse: () => Promise<PlanMusic | null>;
  preferences: (edit: PreferenceEdit) => Promise<Preferences | 'changed' | null>;
};

export type PlannerActions = {
  schedule?: ScheduleAction;
  music?: MusicActions;
  change: (change: PlannerChange) => Promise<PlannerResult>;
  verify: () => Promise<{ music: boolean; changed: boolean } | null>;
};

export type Position = { id: string; name: string; serviceId: string | null };
export type Volunteer = { userId: string; name: string };
export type ResponseStatus = 'assigned' | 'pending' | 'accepted' | 'declined';
export type DeliveryOutcome = 'sent' | 'unconfigured' | 'failed';
export type Dispatch = (message: {
  to: string;
  locale: string;
  reminder: boolean;
  idempotencyKey: string;
}) => Promise<DeliveryOutcome>;

type Warnings = { overlap: boolean; unavailable: boolean };

export type TeamPosition = Position &
  Warnings & {
    volunteer?: Volunteer;
    status: ResponseStatus | 'open' | 'revoked';
    delivery?: DeliveryOutcome | 'sending';
    lastSent?: string;
    reminder?: boolean;
    canRemind?: boolean;
    canRetry?: boolean;
  };

export type Team = { positions: TeamPosition[]; volunteers: Volunteer[] };
export type LeaderChoice = Position & { leader: string };

export type ScheduleChange =
  | { type: 'availability'; date: string; unavailable: boolean }
  | {
      type: 'respond';
      id: string;
      requestId: string;
      response: 'accepted' | 'declined';
    }
  | (Target & { type: 'position'; name: string; serviceId: string | null })
  | (Target & { type: 'assign'; positionId: string; userId: string | null })
  | (Target & {
      type: 'remove' | 'request' | 'remind' | 'retry';
      positionId: string;
    });

export type ScheduleAction = (change: ScheduleChange) => Promise<PlannerResult>;
export type Duty = Warnings & {
  id: string;
  requestId: string;
  status: Exclude<ResponseStatus, 'assigned'>;
  name: string;
  date: string;
  timezone: string;
  venue: string;
  times: Pick<PlanTime, 'id' | 'dayOffset' | 'kind' | 'time' | 'minutes'>[];
  cancelled: boolean;
  remindedAt?: string;
  published: boolean;
};

export type PersonalSchedule = { calendar: boolean; dates: string[]; duties: Duty[] };
export type Opening = {
  planId: string;
  date: string;
  service: string;
  time: string;
  position: TeamPosition;
};

export type CalendarAction = (operation: 'generate' | 'revoke') => Promise<string | null>;

export type Period = { from: string; to: string; serviceTypeId?: string };
export type OverviewView = Partial<Period> & { compare?: boolean };

export type OverviewService = {
  time: string;
  opening: string;
  reading: string;
  songs: number;
  keyed: number;
  pinned?: number;
  missing: number;
  coverage?: { accepted: number; required: number };
};

export type OverviewPlan = Pick<
  Plan,
  | 'date'
  | 'id'
  | 'title'
  | 'theme'
  | 'series'
  | 'season'
  | 'speaker'
  | 'worshipLeader'
  | 'timezone'
  | 'cancelled'
  | 'serviceTypeId'
> & {
  service: string;
  services: OverviewService[];
  draft?: {
    version: number;
    items: (Pick<OrderItem, 'id' | 'title' | 'kind' | 'section' | 'key'> & { times?: string[] })[];
  };
};

export type RotationRole = { serviceTypeId: string; name: string; time: string | null };
export type Workload = Volunteer & {
  dates: string[];
  assigned: number;
  pending: number;
  accepted: number;
};

export type Overview = {
  period: Period;
  compare: boolean;
  types: ServiceType[];
  templates?: TemplateSummary[];
  plans: OverviewPlan[];
  team?: { roles: RotationRole[]; people: Workload[] };
};

export type Recurrence = {
  type: 'repeat';
  serviceTypeId: string;
  templateId?: string;
  lessons?: Record<string, { theme: string; scripture: string }>;
  first: string;
  weeks: number;
  end: { count: number } | { until: string };
  series: string;
  season: string;
};

export type Rotation = RotationRole & {
  type: 'rotate';
  from: string;
  to: string;
  every: number;
  users: string[];
};

export type Batch = Recurrence | Rotation;
export type BatchReview = {
  fingerprint: string;
  dates: {
    date: string;
    skip?: 'duplicate_date' | 'occupied' | 'ambiguous';
    userId?: string;
    warnings?: Warnings;
  }[];
  schedule?: { timezone: string; venue: string; times: PlanTime[]; manual: number };
};

export type CopyItems = { source: Target; destination: Target; items: string[] };
export type OverviewActions = {
  batch: (input: Batch, fingerprint?: string) => Promise<BatchReview | PlannerResult>;
  copy: (input: CopyItems) => Promise<PlannerResult>;
};

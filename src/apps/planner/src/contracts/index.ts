import type {
  CollectionChoice,
  PreferenceEdit,
  Preferences,
  Song,
  SongsActions,
} from '@sundae/app-songs/contracts';
import type {
  Availability,
  PersonalChange,
  CombinedEntry,
  preferenceWarnings,
} from './Availability';
import type { MailingActions } from './Communication';
import type { LiveActions, LiveSlot, LiveTime } from './Live';
import type { LineupTeam, LineupSummary, SavedView, MatrixAction } from './Matrix';
import type { Attachment, MediaActions, MediaChoice } from './Media';
import type { NoteInput, NoteOptions, PlanNote, PlannerSettings, SettingsChange } from './Notes';

export * from './Media';
export * from './Matrix';
export type * from './Availability';
export type * from './Live';
export type * from './Communication';
export { matchesReview, publicationReview } from '../Publication';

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
  kind: 'service' | 'rehearsal' | 'arrival' | 'setup' | 'teardown';
  optIn?: boolean;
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

export type MusicPlacement = 'response' | 'closing';

export type OrderItem = {
  id: string;
  section: 'before' | 'during' | 'after';
  kind: 'heading' | 'general' | 'reading' | 'song' | 'placeholder';
  placement?: MusicPlacement;
  title: string;
  key: string;
  /** An immutable Songs revision identifies both song and arrangement. */
  revisionId?: string;
  leader: string;
  positionId?: string;
  memberId?: string;
  sequence?: number[];
  recording?: string;
  resource?: string;
  transition?: string;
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
  order: ServiceOrder & { chartDetailsHidden?: true };
  starts: Record<string, number>;
};

export type PlanDifference =
  | { kind: 'media_changed' | 'first' | 'reordered' | 'target_changed' }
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
  lastDayOffset?: number;
  id: string;
  name: string;
  serviceTypeId: string;
  venue: string;
  timezone: string;
  services: string[];
  count: number;
};

export type Coverage = { accepted: number; required: number };
export type PublicationState = 'draft' | 'published' | 'unpublished_changes';

export type ServiceStaffing = {
  vacancies: { id: string; name: string; group?: string; services: string[]; serviceId?: string }[];
  requests?: { count: number; group?: string; positionId?: string };
};

export type PlanSummary = Pick<
  Plan,
  'id' | 'date' | 'serviceTypeId' | 'title' | 'theme' | 'series' | 'cancelled'
> & {
  services: string[];
  serviceName?: string;
  publication?: PublicationState;
  nextService?: LiveTime & {
    venue: string;
    timezone: string;
    otherServices: { date: string; time: string }[];
    staffing?: ServiceStaffing;
  };
  coverage?: Coverage;
};

export type AgendaEntry = Pick<PlanTime, 'id' | 'kind' | 'time' | 'label' | 'minutes'> &
  Pick<Plan, 'serviceTypeId' | 'title' | 'venue' | 'timezone' | 'cancelled'> & {
    planId: string;
    serviceName: string;
    /** Local date of the schedule entry, including its day offset. */
    date: string;
    /** Zero-based page of the plan under the current filters. */
    page: number;
  };

export type PlanCalendar = {
  month: string;
  day: string;
  markers: string[];
  agenda: AgendaEntry[];
};

export type AdjacentPlan = Pick<Plan, 'id' | 'date' | 'title'>;
export type PlannerPanel = 'order' | 'teams' | 'music' | 'live' | 'review';

export type PlannerView = {
  tab: 'upcoming' | 'past' | 'archived';
  layout?: 'agenda' | 'calendar';
  serviceTypeId?: string;
  search?: string;
  month?: string;
  day?: string;
  groupId?: string;
  focusPlanId?: string;
  /** Omit the plan to show Services. */
  plan?: string;
  serviceId?: string;
  panel?: PlannerPanel;
  itemId?: string;
  positionId?: string;
  returnTo?: OverviewReturn;
  published?: boolean;
  page: number;
};

// Links created before Services opened a calendar beside the grouped list.
export function servicesLayout(view: PlannerView) {
  return view.layout ?? (view.month || view.day || view.groupId ? 'calendar' : 'agenda');
}

export type * from './Notes';

export type PlannerSnapshot = {
  settings?: PlannerSettings;
  extraNotes?: PlanNote[];
  noteOptions?: NoteOptions;
  attachments?: Attachment[];
  mediaChoices?: MediaChoice[];
  recurring?: Record<string, { files: Attachment[]; choices: MediaChoice[] }>;
  types: ServiceType[];
  timezone: string;
  plans: PlanSummary[];
  calendar?: PlanCalendar;
  adjacent?: { previous?: AdjacentPlan; next?: AdjacentPlan };
  active?: Plan;
  leaders?: LeaderChoice[];
  team?: Team;
  completions?: { serviceId: string; completed: boolean }[];
  musicians?: Volunteer[];
  publication?: Publication;
  liveTimes?: LiveSlot[];
  pendingChanges?: PlanDifference[];
  requiresSongsToPublish?: boolean;
  musicSuspended?: boolean;
  templates?: TemplateSummary[];
  hasNext: boolean;
};

type Target = Pick<Plan, 'id' | 'version'>;

export type PlanSource = Target & { source: 'draft' | 'published' };

export type ReschedulePosition = {
  id: string;
  name: string;
  volunteer: string;
  status: TeamPosition['status'];
  before: string[];
  after: string[];
  existing: Warnings;
  proposed: Warnings;
  blocked: boolean;
  changesPastService?: boolean;
  substitute: boolean;
};

export type RescheduleReview = {
  token: string;
  before: Pick<PlanEdit, 'date' | 'timezone' | 'venue' | 'times'>;
  after: Pick<PlanEdit, 'date' | 'timezone' | 'venue' | 'times'>;
  positions: ReschedulePosition[];
  unchanged: ReschedulePosition[];
};

export type DraftSource =
  | { kind: 'previous'; id: string; version: number }
  | { kind: 'template'; id: string }
  | { kind: 'blank' };

export type DraftBasis = { source: DraftSource; fingerprint: string };

export type DraftRequest = {
  serviceTypeId: string;
  source?: DraftSource;
  refresh?: boolean;
  day?: string;
};

export type DraftOptions = {
  plans: (Target & Pick<PlanEdit, 'title' | 'date'>)[];
  templates: { id: string; name: string }[];
  source: DraftSource;
  preview:
    | {
        plan: PlanEdit;
        fingerprint: string;
        items: number;
        positions?: number;
        manual: number;
      }
    | Exclude<PlannerResult, 'ok'>;
};

export type DraftAction = (request: DraftRequest) => Promise<DraftOptions | null>;

export type PlannerChange =
  | (Target & { type: 'note'; settingsVersion: number; note: NoteInput; remove?: boolean })
  | (Target & {
      type: 'publish';
      notify?: boolean;
      serviceTypeVersion: number;
      reviewedLeaders?: string[];
    })
  | { type: 'serviceType'; serviceType: ServiceType }
  | {
      type: 'plan';
      plan: PlanEdit;
      basis?: DraftBasis;
      review?: { token: string; reconfirm: boolean };
    }
  | (Target & { type: 'appendSong'; revisionId: string; key: string })
  | (Target & {
      type: 'importCollection';
      collectionId: string;
      collectionVersion: number;
    })
  | (Target & { type: 'order'; order: Plan['order']; repeat?: { source: string; copy: string } })
  | (Target & { type: 'saveTemplate'; name: string })
  | { type: 'useTemplate'; id: string; date: string; newId: string }
  | (Target & { type: 'copy'; date: string; newId: string })
  | (Target & { type: 'archive'; archived: boolean })
  | (Target & { type: 'cancel'; notify?: boolean; cancelled: boolean });

export type PlannerResult =
  | 'ok'
  | 'conflict'
  | 'duplicate_ministry'
  | 'duplicate_preset'
  | 'position_limit'
  | 'team_unlinked'
  | 'duplicate_type'
  | 'copy_mismatch'
  | 'invalid_range'
  | 'duplicate_template'
  | 'service_in_use'
  | 'position_in_use'
  | 'position_has_files'
  | 'schedule_locked'
  | 'review_schedule'
  | 'reschedule_access'
  | 'reschedule_blocked'
  | 'completed_time'
  | 'songs_review_required'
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
  history?: HistoryAction;
  add?: AddSongActions;
};

export type AddSongActions = {
  plans: () => Promise<SongDestination[] | null>;
  append: (change: Extract<PlannerChange, { type: 'appendSong' }>) => Promise<PlannerResult>;
};

export type PlanMusic = { charts: Song[]; preferences: Preferences };

export type MusicActions = {
  history?: HistoryAction;
  recall?: (input: RecallRequest) => Promise<{ key: string; date: string } | null>;
  lookup: SongsActions['lookup'];
  collections: () => Promise<CollectionChoice[] | null>;
  rehearse: () => Promise<PlanMusic | null>;
  preferences: (edit: PreferenceEdit) => Promise<Preferences | 'changed' | null>;
};

export type PlannerActions = {
  configure?: (change: SettingsChange) => Promise<PlannerResult>;
  media?: MediaActions;
  live?: LiveActions;
  draft?: DraftAction;
  repeat?: (input: Recurrence, fingerprint?: string) => Promise<BatchReview | PlannerResult>;
  previewReschedule?: (plan: PlanEdit) => Promise<RescheduleReview | Exclude<PlannerResult, 'ok'>>;
  automatic?: AutomaticAction;
  mailing?: MailingActions;
  completion?: CompletionActions;
  schedule?: ScheduleAction;
  candidates?: CandidateAction;
  music?: MusicActions;
  change: (change: PlannerChange) => Promise<PlannerResult>;
  verify: () => Promise<{
    music: boolean;
    changed: boolean;
    musicSuspended?: boolean;
    hiddenNoteIds?: string[];
  } | null>;
};

export type MinistryRole = { id: string; name: string; needed: number };
export type Ministry = {
  id: string;
  version: number;
  name: string;
  positions: MinistryRole[];
};
export type MinistryMember = {
  userId: string;
  active: boolean;
  leader: boolean;
  positionIds: string[];
};
export type MinistryDirectory = {
  teams: (Ministry & { serviceTypeIds: string[]; members: MinistryMember[] })[];
  types: Pick<ServiceType, 'id' | 'name'>[];
  people: (Volunteer & { generation: string })[];
};
export type MinistryChange =
  | { type: 'team'; id: string; version: number; name: string; serviceTypeIds: string[] }
  | (Target & { type: 'role'; positionId?: string; name: string; needed: number })
  | (Target & MinistryMember & { type: 'member'; generation: string });
export type MinistryAction = (change: MinistryChange) => Promise<PlannerResult>;

export type CallRules = Record<string, boolean>;
export type TeamCalls = Record<string, CallRules>;

export type DutyScope = {
  /** A single start uses the original column. Null without a subset includes future services. */
  serviceId: string | null;
  serviceIds?: string[] | null;
  calls?: CallRules | null;
};

export type Position = DutyScope & {
  teamId?: string | null;
  teamPositionId?: string | null;
  seat?: number | null;
  id: string;
  name: string;
  group?: string | null;
};
export type Volunteer = { userId: string; name: string };
export type ResponseStatus = 'assigned' | 'pending' | 'accepted' | 'declined';
export type DeliveryOutcome = 'sent' | 'unconfigured' | 'failed';
export type DeliveryState =
  | DeliveryOutcome
  | 'muted'
  | 'queued'
  | 'sending'
  | 'superseded'
  | 'unverified';
export type ScheduleEmail = { from?: string; subject: string; text: string };
export type Dispatch = (
  message: {
    to: string;
    locale: string;
    reminder: boolean;
    idempotencyKey: string;
    email?: ScheduleEmail;
  },
  canRetry: () => Promise<boolean>,
) => Promise<DeliveryOutcome | { outcome: 'failed'; retryAt: Date }>;

export type Warnings = {
  overlap: boolean;
  unavailable: boolean;
  preferences?: (typeof preferenceWarnings)[number][];
};

export type Candidate = Volunteer & Warnings & { lastScheduled?: string };
export type CandidateRequest = Target & { positionId: string };
export type CandidateAction = (request: CandidateRequest) => Promise<Candidate[] | null>;

export type PositionWarnings = Pick<Position, 'id'> & Warnings;

export type ReviewedPosition = PositionWarnings & {
  status: TeamPosition['status'];
  volunteer?: Pick<Volunteer, 'userId'>;
};

export type TeamPosition = Position & {
  signup?: boolean;
  declineReason?: string;
  seekingCover?: boolean;
  attendance?: CallRules | null;
  ended?: boolean;
} & Warnings & {
    volunteer?: Volunteer;
    status: ResponseStatus | 'open' | 'revoked';
    locksSchedule?: boolean;
    led?: boolean;
    ineligible?: boolean;
    unlinked?: boolean;
    delivery?: DeliveryState;
    lastSent?: string;
    reminder?: boolean;
    canRemind?: boolean;
    canRetry?: boolean;
    retryAt?: string;
  };

export type Team = {
  teamCalls?: TeamCalls;
  ministries?: Ministry[];
  positions: TeamPosition[];
  withdrawOnly?: boolean;
  endedServiceIds?: string[];
};
export type LeaderChoice = Position & { leader: string };

export type RegroupPosition = Target & {
  type: 'regroup';
  positionId: string;
  group?: string | null;
};

type RequestRef = { id: string; requestId: string };
export type SubstituteAction = (request: RequestRef) => Promise<{
  version: number;
  people: { key: string; name: string }[];
} | null>;

export type VolunteerChange =
  | (RequestRef & { type: 'respond'; response: 'accepted' | 'declined'; reason?: string })
  | (RequestRef & { type: 'withdraw'; reason?: string })
  | (RequestRef & { type: 'askSubstitute'; version: number; key: string })
  | (RequestRef & { type: 'cancelSubstitute'; offerId: string })
  | (CandidateRequest & { type: 'signup'; offerId: string })
  | (CandidateRequest & {
      type: 'answerSubstitute';
      offerId: string;
      response: 'accepted' | 'declined';
    });

export type ScheduleChange =
  | PersonalChange
  | VolunteerChange
  | (CandidateRequest & { type: 'sheet'; open: boolean })
  | (Target & { type: 'position' } & DutyScope & Pick<Position, 'name' | 'group'>)
  | (Target & {
      type: 'ministry';
      teamId: string;
      teamVersion: number;
      teamPositionId?: string;
    } & DutyScope)
  | (Target & { type: 'teamCalls'; teamId: string; calls: CallRules })
  | (Target & { type: 'duties'; positionId: string; calls: CallRules } & DutyScope)
  | (Target & { type: 'attendance'; positionId: string; calls: CallRules })
  | RegroupPosition
  | (Target & {
      type: 'assign';
      positionId: string;
      userId: string | null;
      reviewedWarnings?: Warnings;
    })
  | (Target & {
      type: 'remove' | 'request' | 'remind' | 'retry';
      positionId: string;
    });

export type ScheduleAction = (change: ScheduleChange) => Promise<PlannerResult>;
export type DutyPublication = { serviceIds: string[]; changes: PlanDifference[] };
export type Duty = Warnings & {
  canFindSubstitute?: boolean;
  pendingSubstitute?: string;
  seat?: number;
  ineligible?: boolean;
  id: string;
  serviceId: string | null;
  requestId: string;
  status: Exclude<ResponseStatus, 'assigned'>;
  name: string;
  group?: string | null;
  date: string;
  timezone: string;
  venue: string;
  times: (Pick<PlanTime, 'id' | 'dayOffset' | 'kind' | 'time' | 'minutes'> & { start: number })[];
  cancelled: boolean;
  remindedAt?: string;
  publication?: DutyPublication;
};

export type Opportunity = CandidateRequest &
  Pick<Duty, 'date' | 'name' | 'group' | 'seat' | 'venue' | 'timezone' | 'times'> & {
    offerId: string;
    substitute: boolean;
    blocked?: boolean;
  };

export type PersonalSchedule = {
  opportunities?: Opportunity[];
  availability?: Availability;
  combined?: CombinedEntry[];
  page: number;
  hasNext: boolean;
  calendarGeneration: string | null;
  dates: string[];
  duties: Duty[];
};
export type Opening = {
  planId: string;
  date: string;
  service: string;
  time: string;
  position: TeamPosition;
  calls?: Pick<PlanTime, 'time' | 'dayOffset' | 'kind'>[];
};

export type OpeningsView = Pick<PlannerView, 'month' | 'page'>;
export type OpeningPage = {
  month: string;
  page: number;
  hasNext: boolean;
  rows: Opening[];
};

export type CalendarLink = { url: string; generation: string };
export type CalendarAction = (
  operation: 'generate' | 'revoke',
) => Promise<CalendarLink | 'revoked' | null>;

export type Period = { from: string; to: string; serviceTypeId?: string };
export type OverviewView = Partial<Period> & {
  layoutId?: string;
  column?: string;
  compare?: boolean;
  series?: string;
  season?: string;
};
export type OverviewReturn = OverviewView & Period & { type: 'overview' };

export type OverviewSong = Pick<
  OrderItem,
  'id' | 'title' | 'key' | 'section' | 'placement' | 'serviceIds'
> & {
  kind: 'song' | 'placeholder';
};

export type OverviewRole = Position & {
  editable?: boolean;
  status: TeamPosition['status'];
  volunteerName?: string;
};

export type OverviewService = {
  dayOffset?: number;
  serviceId: string;
  time: string;
  openingId?: string;
  roles?: OverviewRole[];
  reading: string;
  songs: number;
  keyed: number;
  pinned?: number;
  missing: number;
  coverage?: Coverage;
};

export type OverviewSummary = Pick<
  Plan,
  'date' | 'id' | 'title' | 'series' | 'season' | 'cancelled' | 'serviceTypeId'
> & {
  service: string;
  coverage?: Coverage;
  services: Pick<OverviewService, 'serviceId' | 'time' | 'dayOffset' | 'coverage'>[];
  draft?: { version: number; roleIndexes?: number[] };
};

export type OverviewPlan = Omit<OverviewSummary, 'services' | 'draft'> &
  Pick<Plan, 'theme' | 'speaker' | 'worshipLeader' | 'timezone' | 'scripture'> & {
    music: OverviewSong[];
    services: OverviewService[];
  };

export type CopyChoice = Pick<
  OrderItem,
  'id' | 'title' | 'kind' | 'section' | 'key' | 'placement'
> & {
  times?: string[];
};

export type RotationRole = Pick<
  Position,
  'name' | 'group' | 'teamId' | 'teamPositionId' | 'seat'
> & {
  serviceTypeId: string;
  time: string | null;
  starts?: Pick<PlanTime, 'time' | 'dayOffset'>[];
};
export type Workload = Volunteer & {
  dates: string[];
  assigned: number;
  pending: number;
  accepted: number;
};

export type Overview = {
  views?: (SavedView & { id: string })[];
  period: Period;
  compare: boolean;
  types: ServiceType[];
  templates?: TemplateSummary[];
  plans: OverviewSummary[];
  columns: OverviewPlan[];
  canCopy?: boolean;
  team?: {
    lineups?: LineupSummary[];
    lineupTeams?: LineupTeam[];
    messageTeams?: { id: string; name: string }[];
    roles: RotationRole[];
    people: Workload[];
    customExclusions?: Record<string, string[]>;
  };
};

export type SelectablePlan = OverviewSummary & Required<Pick<OverviewSummary, 'draft'>>;

export const selectionLimit = 24;

export function selectablePlans(overview: Overview, view?: OverviewView) {
  const { period } = overview;
  return overview.plans.filter(
    (plan): plan is SelectablePlan =>
      Boolean(plan.draft) &&
      !plan.cancelled &&
      plan.date >= period.from &&
      plan.date <= period.to &&
      (!period.serviceTypeId || plan.serviceTypeId === period.serviceTypeId) &&
      (!view?.series || plan.series === view.series) &&
      (!view?.season || plan.season === view.season),
  );
}

export function planTarget(plan: SelectablePlan): Target {
  return { id: plan.id, version: plan.draft.version };
}

export type Recurrence = {
  type: 'repeat';
  serviceTypeId: string;
  templateId?: string;
  draft?: { plan: PlanEdit; basis: DraftBasis };
  lessons?: Record<string, { theme: string; scripture: string }>;
  first: string;
  weeks: number;
  end: { count: number } | { until: string };
  series: string;
  season: string;
};

export type Rotation = RotationRole & {
  type: 'rotate';
  plans: Target[];
  from: string;
  to: string;
  every: number;
  users: string[];
};

export type AutomaticSelection = {
  plans: Target[];
  teamId?: string;
  choices: { positionId: string; userId: string | null }[];
};
export type AutomaticInput =
  | (AutomaticSelection & { type: 'review' })
  | (AutomaticSelection & { type: 'apply'; fingerprint: string })
  | { type: 'undo'; runId: string; planIds: string[] };

export type Suggestion = Volunteer & {
  workload: number;
  lastScheduled?: string;
  preferences?: Warnings['preferences'];
};
export type AutomaticReview = {
  fingerprint: string;
  seats: {
    planId: string;
    date: string;
    title: string;
    timezone: string;
    positionId: string;
    team: string;
    name: string;
    seat: number;
    times: Pick<PlanTime, 'kind' | 'time' | 'dayOffset'>[];
    selected?: string;
    candidates: Suggestion[];
    reason?: 'auto_only' | 'auto_preferred' | 'auto_lighter' | 'auto_history' | 'auto_tied';
    gap?: 'auto_unqualified' | 'auto_busy' | 'auto_limit' | 'auto_skipped';
  }[];
};
export type AutomaticResult =
  | AutomaticReview
  | { runId: string; planIds: string[] }
  | PlannerResult;
export type AutomaticAction = (input: AutomaticInput) => Promise<AutomaticResult>;

export type Batch = Recurrence | Rotation;
export type BatchReview = {
  fingerprint: string;
  role?: RotationRole;
  dates: {
    date: string;
    plan?: Pick<Plan, 'id' | 'title' | 'timezone' | 'venue'> & {
      times: string[];
      calls?: Pick<PlanTime, 'time' | 'dayOffset' | 'kind'>[];
    };
    skip?: 'duplicate_date' | 'occupied' | 'ambiguous';
    userId?: string;
    warnings?: Warnings;
  }[];
  schedule?: { timezone: string; venue: string; times: PlanTime[]; manual: number };
};

export type CopyItems = { source: Target; destination: Target; items: string[] };
export type OverviewActions = {
  matrix?: MatrixAction;
  draft?: DraftAction;
  create?: PlannerActions['change'];
  automatic?: AutomaticAction;
  mailing?: MailingActions;
  sources: (plans: Target[]) => Promise<string[] | null>;
  choices: (source: Target) => Promise<CopyChoice[] | null>;
  batch: (input: Batch, fingerprint?: string) => Promise<BatchReview | PlannerResult>;
  copy: (input: CopyItems) => Promise<PlannerResult>;
};

export type Performance = Pick<
  OrderItem,
  'id' | 'title' | 'key' | 'revisionId' | 'leader' | 'memberId'
> & {
  added: boolean;
  skipped: boolean;
};

export type Completion = {
  serviceId: string;
  token: string | null;
  songs: Performance[];
};

export type CompletionActions = {
  load: (serviceId: string) => Promise<Completion | null>;
  save: (change: Completion & { undo?: boolean }) => Promise<PlannerResult>;
};

export type Appearance = {
  archived: boolean;
  added: boolean;
  occurrence?: { itemId: string; current: number; total: number };
  planId: string;
  serviceId: string;
  date: string;
  time: string;
  service: string;
  arrangementId: string;
  revision: number;
  arrangement: string;
  key: string;
  placement?: MusicPlacement;
  leader: string;
  evidence: 'scheduled' | 'upcoming' | 'performed' | 'skipped';
};

export type HistoryFilter = 'all' | 'introduced' | 'inactive' | 'upcoming';
export type HistoryView = { page: number; search: string; filter: HistoryFilter };
export type SongHistoryView = {
  songId: string;
  arrangementId?: string;
  arrangementPage?: number;
  pastPage?: number;
  upcomingPage?: number;
};
export type HistoryQuery = HistoryView | SongHistoryView | { details: SongHistoryView[] };
export type AppearancePage = { rows: Appearance[]; hasNext: boolean };

export type SongHistory = {
  songId: string;
  title: string;
  lastScheduled?: string;
  lastPerformed?: string;
  scheduled: number;
  performed: number;
  upcoming: number;
  rotation?: 'introduced' | 'inactive';
  arrangements: { id: string; name: string }[];
  moreArrangements: boolean;
  past?: AppearancePage;
  coming?: AppearancePage;
};

export type MusicHistory = {
  from: string;
  through: string;
  songs: SongHistory[];
  hasNext: boolean;
};

export type RecallRequest = Pick<OrderItem, 'memberId' | 'positionId' | 'key'> & {
  revisionId: string;
};

export type HistoryAction = (query: HistoryQuery) => Promise<MusicHistory | null>;

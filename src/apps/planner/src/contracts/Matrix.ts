import type {
  AutomaticSelection,
  OverviewView,
  Period,
  PlannerResult,
  PlanTime,
  Suggestion,
} from './index';

export const comparisonRows = [
  'series',
  'season',
  'theme',
  'worshipLeader',
  'readiness',
  'positions',
  'plan_column',
  'music_tab',
  'teams_tab',
] as const;
export type ComparisonRow = (typeof comparisonRows)[number];

export type SavedView = {
  type: 'view';
  name: string;
  period: Period;
  compare: boolean;
  filters: Pick<OverviewView, 'series' | 'season'>;
  rows: ComparisonRow[];
};

export type Lineup = {
  type: 'lineup';
  name: string;
  serviceTypeId: string;
  teamId: string;
  seats: { positionId: string; seat: number; userId: string }[];
};

export type LineupTeam = {
  teamId: string;
  name: string;
  serviceTypeId: string;
  roles: { id: string; name: string; needed: number; eligible: string[] }[];
};

export type PresetChange = SavedView | Lineup | { type: 'remove'; id: string };
export type PresetAction = (input: PresetChange) => Promise<PlannerResult>;
export type LineupSummary = Omit<Lineup, 'seats'> & { id: string };

export type MatrixSelection = Pick<AutomaticSelection, 'plans'> &
  ({ type: 'cell'; positionId: string; sourceId?: string } | { type: 'lineup'; lineupId: string });

export type MatrixReview = {
  fingerprint: string;
  seats: {
    date: string;
    title: string;
    timezone: string;
    role: string;
    times: Pick<PlanTime, 'time' | 'dayOffset' | 'kind'>[];
    candidates: Suggestion[];
    gap?:
      | 'auto_skipped'
      | 'auto_busy'
      | 'auto_limit'
      | 'auto_unqualified'
      | 'occupied'
      | 'matrix_missing';
  }[];
};

export type MatrixAction = (
  input: MatrixSelection,
  approval?: { fingerprint: string; userId?: string },
) => Promise<MatrixReview | PlannerResult>;

export type Block = {
  id: string;
  from: string;
  through: string | null;
  repeat: 'daily' | 'weekly' | 'fortnightly';
  timezone: string;
  hours: { start: string; end: string } | null;
};

export type ServingPreferences = {
  monthly: number | null;
  weeks: number[];
  times: string[];
  limits: { teamId: string; monthly: number }[];
};

export type AvailabilitySettings = {
  blocks: Block[];
  preferences: ServingPreferences;
  sharing: boolean;
};

export type HouseholdMode = 'together' | 'separate';
export type HouseholdLink = {
  id: string;
  mode: HouseholdMode;
  name?: string;
  confirmation?: string;
  state: 'invite' | 'confirm' | 'waiting' | 'linked';
};

export type Availability = AvailabilitySettings & {
  version: string;
  timezone: string;
  teams: { id: string; name: string }[];
  links: HouseholdLink[];
};

export type PersonalChange =
  | { type: 'availability'; date: string; unavailable: boolean }
  | {
      type: 'settings';
      version: string;
      edit:
        | { kind: 'block'; block: Block; replaceDate?: string }
        | { kind: 'delete'; id: string }
        | { kind: 'preferences'; preferences: ServingPreferences }
        | { kind: 'sharing'; enabled: boolean };
    }
  | {
      type: 'household';
      edit:
        | { kind: 'invite'; mode: HouseholdMode }
        | { kind: 'join'; id: string; mode: HouseholdMode }
        | { kind: 'confirm'; id: string; confirmation: string }
        | { kind: 'remove'; id: string };
    };

export type CombinedEntry = {
  church: string;
  role: string;
  timezone: string;
  start: number;
  end: number;
  kind: 'service' | 'rehearsal' | 'setup' | 'arrival' | 'teardown';
  status: 'pending' | 'accepted';
  overlap: boolean;
};

export const preferenceWarnings = [
  'frequency_limit',
  'team_limit',
  'week_preference',
  'time_preference',
  'household_preference',
] as const;

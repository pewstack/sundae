import type { Key } from '../Chart';

export type SongsSection = 'library' | 'setlists' | 'drafts';

export type SongsView = {
  editor?: 'new' | 'song' | 'details';
  search?: string;
  song?: string;
  set?: string;
  archived?: boolean;
};

export type SongsNavigation = {
  view: SongsView;
  getSetEntryLink?: (setId: string, entryId: string) => string;
  getLink?: (view: SongsView) => string;
  onNavigate: (view: SongsView, options?: { replace: boolean }) => void;
};

export type SongFields = {
  title: string;
  writer: string;
  artist: string;
  language: string;
  credits: string;
  source: string;
  chart: string;
  arrangement: string;
  key: Key;
  tempo: number;
  meter: string;
};

/** One published arrangement or private draft. Version protects the whole song on write. */
export type Song = SongFields & {
  id: string;
  songId: string;
  version: number;
  revisionId: string;
  revision: number;
  publishedAt: string;
  publishedBy: string;
  archived: boolean;
};

export type SetEntry = {
  id: string;
  revisionId: string;
  key: Key;
};

export type Setlist = {
  id: string;
  title: string;
  version: number;
  entries: SetEntry[];
};

export type Preferences = {
  chords: boolean;
  large: boolean;
  capos: Record<string, number>;
  favorites?: string[];
};

export type Collection = {
  library: Song[];
  history: Song[];
  drafts: Song[];
  sets: Setlist[];
  preferences: Preferences;
};

export type SongEdit = SongFields & {
  id: string;
  songId: string;
  version: number;
};

export type SongsChange =
  | { type: 'publish' | 'draft'; song: SongEdit }
  | {
      type: 'copy';
      id: string;
      version: number;
      songId: string;
      arrangementId: string;
      title: string;
    }
  | { type: 'archive'; songId: string; version: number; archived: boolean }
  | { type: 'set'; set: Setlist }
  | { type: 'preferences'; preferences: Preferences };

export type SongsFailure = 'invalid' | 'conflict' | 'unavailable' | 'failed';
export type SongsResult =
  | { status: 'ok'; collection: Collection; canEdit: boolean }
  | { status: SongsFailure };
export type SongsActions = {
  read: () => Promise<SongsResult>;
  change: (
    change: SongsChange,
  ) => Promise<SongsResult | { status: 'preferences'; canEdit: boolean }>;
  verify: () => Promise<boolean>;
};

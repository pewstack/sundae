import type { Key } from '../Chart';

export { parseKey } from '../Chart';

export type SongsSection = 'library' | 'collections';

export type LibraryFilters = {
  tab: 'all_songs' | 'favorites' | 'recent';
  key?: Key;
  descending: boolean;
  page: number;
};

export type SongsView = {
  editor?: 'new' | 'song' | 'details';
  /** May contain unpublished lyrics. Never include this value in a link. */
  search?: string;
  filters?: LibraryFilters;
  previewId?: string;
  song?: string;
  collection?: string;
  archived?: boolean;
};

export type SongsNavigation = {
  view: SongsView;
  getCollectionEntryLink?: (collectionId: string, entryId: string) => string;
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

/** One published arrangement. Version protects the whole song on write. */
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

export type CollectionEntry = {
  id: string;
  revisionId: string;
  key: Key;
};

export type ChartTarget = {
  revisionId: string;
  pin?: { collectionId: string; entryId: string };
};

export type CollectionEdit = {
  id: string;
  title: string;
  isPublic: boolean;
  version: number;
  entries: CollectionEntry[];
};

export type Collection = CollectionEdit & { isOwner: boolean; canClaim: boolean };

export type Preferences = {
  chords: boolean;
  large: boolean;
  capos: Record<string, number>;
  favorites?: string[];
};

export type PreferenceEdit =
  | { setting: 'chords' | 'large'; value: boolean }
  | { setting: 'capo'; id: string; value: number }
  | { setting: 'favorite'; songId: string; value: boolean };

export type SongsSnapshot = {
  library: Song[];
  history: Song[];
  collections: Collection[];
  preferences: Preferences;
};

export type SongEdit = SongFields & {
  id: string;
  songId: string;
  version: number;
};

export type SongsChange =
  | { type: 'publish'; song: SongEdit }
  | { type: 'archive'; songId: string; version: number; archived: boolean }
  | { type: 'collection'; collection: CollectionEdit }
  | { type: 'claimCollection'; collectionId: string; version: number }
  | { type: 'preferences'; edit: PreferenceEdit };

type RequestFailure = 'invalid' | 'conflict' | 'unavailable' | 'failed';
export type SongsFailure = RequestFailure | 'missing_record';
export type SongsResult =
  | { status: 'ok'; snapshot: SongsSnapshot; canEdit: boolean }
  | { status: RequestFailure };
export type SongsActions = {
  read: () => Promise<SongsResult>;
  change: (
    change: SongsChange,
  ) => Promise<SongsResult | { status: 'preferences'; canEdit: boolean; preferences: Preferences }>;
  verify: () => Promise<{ publicCollectionIds: string[] } | null>;
  verifyChart: (chart: ChartTarget) => Promise<'ok' | 'missing_record' | 'unavailable'>;
};

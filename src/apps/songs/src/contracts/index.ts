import type { Annotation, AnnotationEdit } from '../Annotations';
import type { Key } from '../Chart';

export { parseKey } from '../Chart';
export { maxAttachmentBytes } from '../Limits';

export const songReportResource = 'song-report';
export const songFileResource = 'song-file';

export type SongsSection = 'library' | 'collections';

export type DateRange = { from?: string; to?: string };

export type LibraryCriteria = DateRange & {
  tags?: string;
  artist?: string;
  language?: string;
  minTempo?: number;
  maxTempo?: number;
  meter?: string;
  never?: boolean;
};

export type LibraryFilters = {
  criteria?: LibraryCriteria;
  tab: 'all_songs' | 'favorites' | 'recent';
  key?: Key;
  descending: boolean;
  page: number;
};

export type SavedSearch = {
  name: string;
  search: string;
  filters: LibraryFilters;
  archived: boolean;
};

export type UsageEdit = {
  id: string;
  version: number;
  revisionId: string;
  date: string;
  key: Key;
  printed: number;
  projected: number;
  recorded: number;
  translated: number;
  source: string;
  credits: string;
  ccli: string;
};

export type UsageEntry = UsageEdit &
  Pick<Song, 'songId' | 'title' | 'arrangement' | 'revision' | 'writer' | 'artist'> & {
    arrangementId: string;
  };

export type UsageQuery = DateRange & { songId?: string; arrangementId?: string };
export type UsageReport = {
  page: number;
  entries: UsageEntry[];
  totals: Pick<UsageEdit, 'printed' | 'projected' | 'recorded' | 'translated'> & { uses: number };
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
  ccli?: string;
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

export type SongAttachment = {
  id: string;
  revisionId: string;
  name: string;
  /** Sounding key of the fixed material, or null when it applies in any key. */
  key: Key | null;
  source:
    | { kind: 'link'; url: string }
    | {
        kind: 'pdf' | 'audio';
        objectKey: string;
        contentType: string;
        size: number;
      };
};

type AttachmentDetails = { revisionId: string; name: string; key: Key | '' };

export type AttachmentChange =
  | (AttachmentDetails & { type: 'file'; file: File })
  | (AttachmentDetails & { type: 'link'; url: string })
  | { type: 'remove'; revisionId: string; id: string };

export type SongFiles = {
  getUrl: (objectKey: string, chart: ChartTarget) => string;
  change: (
    change: AttachmentChange,
  ) => Promise<'ok' | 'invalid' | 'unavailable' | 'failed' | 'full'>;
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
  attachments?: SongAttachment[];
};

export type CollectionEntry = {
  id: string;
  revisionId: string;
  key: Key;
  /** Source section indexes in performance order. Omit for the published order. */
  sequence?: readonly number[];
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

export type Collection = CollectionEdit & {
  isOwner: boolean;
  canClaim: boolean;
  /** Total size in library snapshots, where entries include only the active song's appearances. */
  entryCount?: number;
};

export type Preferences = {
  chords: boolean;
  large: boolean;
  capos: Record<string, number>;
  favorites?: string[];
  searches?: SavedSearch[];
};

export type PreferenceEdit =
  | { setting: 'search'; value: SavedSearch }
  | { setting: 'removeSearch'; name: string }
  | { setting: 'chords' | 'large'; value: boolean }
  | { setting: 'capo'; id: string; value: number }
  | { setting: 'favorite'; songId: string; value: boolean };

export type SongSummary = Pick<
  Song,
  | 'id'
  | 'songId'
  | 'revisionId'
  | 'revision'
  | 'publishedAt'
  | 'title'
  | 'writer'
  | 'artist'
  | 'arrangement'
  | 'key'
  | 'tempo'
>;

/** One arrangement that matched a search, with the lyric or credit that matched it. */
export type LibraryMatch = {
  id: string;
  key: Key;
  song: SongSummary;
  snippet: string;
};

/** One page of the library index, grouped by song. */
export type LibraryPage = {
  filters: LibraryFilters;
  items: LibraryMatch[];
  /** Every arrangement of each song on the page, keyed by song. */
  arrangements: Record<string, SongSummary[]>;
  selected?: LibraryMatch;
  active?: LibraryMatch;
  /** The linked song is missing, so no chart may open in its place. */
  unavailable: boolean;
  count: number;
  start: number;
  page: number;
  lastPage: number;
};

/** One page of picker results for adding songs to a rehearsal. */
export type PickerPage = {
  items: LibraryMatch[];
  hasNext: boolean;
  empty: boolean;
};

export type SongsQuery =
  | { section: 'collections'; collection?: string }
  | {
      section: 'library';
      filters: LibraryFilters;
      song?: string;
      previewId?: string;
      search?: string;
      archived?: boolean;
    };

/** A null query skips the snapshot so only library reads receive search text. */
export type SongsChangeQuery = (SongsQuery & { search?: never }) | null;

export type SongLookup =
  | { type: 'usage'; query: UsageQuery; page: number }
  | { type: 'picker'; search: string; page: number }
  | { type: 'versions'; songId: string; arrangementId?: string }
  | { type: 'revision'; revisionId: string }
  | { type: 'titles' };

export type SongLookupResult =
  | { type: 'usage'; report: UsageReport | null }
  | { type: 'picker'; results: PickerPage }
  | {
      type: 'versions';
      versions: Pick<
        SongSummary,
        'id' | 'revisionId' | 'revision' | 'publishedAt' | 'arrangement' | 'key'
      >[];
    }
  | { type: 'revision'; song?: Song; annotations?: Annotation[] }
  | { type: 'titles'; titles: string[] };

export type SongsSnapshot = {
  /** Private to this reader. Never part of a publishable Song. */
  annotations?: Annotation[];
  /** The active library chart or the distinct pins of the open rehearsal. */
  charts: Song[];
  page?: LibraryPage;
  arrangements: SongSummary[];
  pinnedIds: string[];
  collections: Collection[];
  preferences: Preferences;
};

export type SongEdit = SongFields & {
  id: string;
  songId: string;
  version: number;
};

export type SongsChange =
  | { type: 'usage'; entry: UsageEdit }
  | { type: 'removeUsage'; id: string; version: number }
  | { type: 'publish'; song: SongEdit }
  | { type: 'archive'; songId: string; version: number; archived: boolean }
  | { type: 'collection'; collection: CollectionEdit }
  | { type: 'appendEntry'; collectionId: string; version: number; revisionId: string }
  | { type: 'claimCollection'; collectionId: string; version: number }
  | { type: 'preferences'; edit: PreferenceEdit };

type RequestFailure = 'invalid' | 'conflict' | 'unavailable' | 'failed';
export type SongsFailure = RequestFailure | 'missing_record';
export type SongsResult =
  | { status: 'ok'; snapshot: SongsSnapshot; canEdit: boolean }
  | { status: RequestFailure };
export type SongsActions = {
  exportUsage?: (query: UsageQuery) => Promise<string | null>;
  read: (query: SongsQuery) => Promise<SongsResult>;
  lookup: (query: SongLookup) => Promise<SongLookupResult | null>;
  change: (
    change: SongsChange,
    query: SongsChangeQuery,
  ) => Promise<
    | SongsResult
    | { status: 'saved' }
    | { status: 'preferences'; canEdit: boolean; preferences: Preferences }
  >;
  verify: () => Promise<{ publicCollectionIds: string[] } | null>;
  verifyChart: (chart: ChartTarget) => Promise<'ok' | 'missing_record' | 'unavailable'>;
};

export type DownloadScope = { userId: string; organizationId: string; churchId: string };

export type DownloadManifest = {
  annotationTokens?: string[];
  /** Accessible targets for queued edits, including versions outside the collection. */
  annotationTargets?: { chart: ChartTarget; pdfs: string[] }[];
  version: number;
  preferences: Preferences;
  revisions: string[];
  attachments: string[];
};

export type DownloadAccess = 'signedOut' | 'forbidden' | 'removed' | DownloadManifest;

export type DownloadHost = {
  saveAnnotation: (
    scope: DownloadScope,
    edit: AnnotationEdit,
  ) => Promise<'ok' | 'conflict' | 'unavailable' | 'invalid'>;
  account: () => string | undefined;
  /** The collections route a download belongs to, without the locale the reader happens to use. */
  workspace: () => string;
  check: (options: {
    scope: DownloadScope;
    collection: string;
    pendingRevisions?: string[];
    preparing?: boolean;
  }) => Promise<DownloadAccess>;
};

export type CollectionDownloads = DownloadHost & {
  scope: DownloadScope;
  prepare: (assets: string[]) => Promise<void>;
  file: (options: { key: string; chart: ChartTarget; signal?: AbortSignal }) => Promise<Blob>;
};

/** Identifies an appearance in the collection and an occurrence in its performance order. */
export type StagePosition = { id: string; occurrence?: number };

export type SessionRequest = { collectionId: string; version: number } & (
  | { type: 'start'; position: StagePosition }
  | { type: 'read'; sessionId?: string }
  | { type: 'cue'; sessionId: string; serial: number; position: StagePosition }
  | { type: 'end'; sessionId: string }
);

export type SessionResult =
  | { status: 'live'; sessionId: string; position: StagePosition }
  | { status: 'busy' | 'ended' | 'stale' | 'invalid' | 'unavailable' | 'denied' };

export type SessionHost = (request: SessionRequest, signal?: AbortSignal) => Promise<SessionResult>;

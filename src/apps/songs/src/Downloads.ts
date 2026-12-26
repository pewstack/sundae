import type {
  Collection,
  DownloadManifest,
  DownloadScope,
  Preferences,
  Song,
  SongAttachment,
  SongsSnapshot,
} from './contracts';

export type Download = {
  scope: DownloadScope;
  path: string;
  savedAt: number;
  collection: Collection;
  charts: Song[];
  preferences: Preferences;
  files: Map<string, Blob>;
  stale: boolean;
};

export function displaySettings(collection: Collection, preferences: Preferences): Preferences {
  return {
    chords: preferences.chords,
    large: preferences.large,
    capos: Object.fromEntries(collection.entries.map(({ id }) => [id, preferences.capos[id] ?? 0])),
  };
}

export function downloadContent(snapshot: SongsSnapshot, id: string) {
  const collection = snapshot.collections.find((item) => item.id === id);
  if (!collection) {
    return null;
  }
  const revisions = new Set(collection.entries.map((entry) => entry.revisionId));
  const charts = snapshot.charts.filter((song) => revisions.has(song.revisionId));
  return { collection, charts, preferences: displaySettings(collection, snapshot.preferences) };
}

export function downloadFiles(charts: Song[]) {
  return charts.flatMap((song) => song.attachments ?? []);
}

export function missingItems(download: Download) {
  const revisions = new Set(download.charts.map((song) => song.revisionId));
  const files = downloadFiles(download.charts);
  return {
    entries: download.collection.entries.flatMap((entry, index) =>
      revisions.has(entry.revisionId) ? [] : [index + 1],
    ),
    files: files.filter((item) => item.source.kind !== 'link' && !download.files.has(item.id)),
    links: files.filter((item) => item.source.kind === 'link'),
  };
}

export function changed(download: Download, current: DownloadManifest) {
  const revisions = new Set(current.revisions);
  const files = new Set(current.attachments);
  const previous = downloadFiles(download.charts);
  return (
    download.collection.version !== current.version ||
    download.collection.entries.some((entry) => !revisions.has(entry.revisionId)) ||
    JSON.stringify(download.preferences) !== JSON.stringify(current.preferences) ||
    previous.length !== files.size ||
    previous.some((item) => !files.has(item.id))
  );
}

// A download never adopts new content in the background. Drop withdrawn material
// from storage even when the musician has not requested the new version yet.
export function reconcile(download: Download, manifest: DownloadManifest): Download {
  const revisions = new Set(manifest.revisions);
  const attachments = new Set(manifest.attachments);
  const charts = download.charts
    .filter((song) => revisions.has(song.revisionId))
    .map((song) => ({
      ...song,
      attachments: song.attachments?.filter((item) => attachments.has(item.id)),
    }));
  const files = new Map([...download.files].filter(([id]) => attachments.has(id)));
  return { ...download, charts, files, stale: changed(download, manifest) };
}

export function belongsTo(download: Download, scope: DownloadScope) {
  return (
    download.scope.userId === scope.userId &&
    download.scope.churchId === scope.churchId &&
    download.scope.organizationId === scope.organizationId
  );
}

export async function collectFiles(options: {
  collection: Collection;
  charts: Song[];
  read: (item: SongAttachment, entryId: string) => Promise<Blob>;
}) {
  const files = new Map<string, Blob>();
  // Bound memory use for large recordings and fetch each revision only once.
  for (const item of downloadFiles(options.charts)) {
    const { source } = item;
    const pin = options.collection.entries.find((entry) => entry.revisionId === item.revisionId);
    if (source.kind === 'link' || !pin) {
      continue;
    }
    // oxlint-disable-next-line no-await-in-loop -- Keep at most one attachment in flight.
    const blob = await options.read(item, pin.id).catch(() => null);
    if (blob?.size === source.size && blob.type === source.contentType) {
      files.set(item.id, blob);
    }
  }
  return files;
}

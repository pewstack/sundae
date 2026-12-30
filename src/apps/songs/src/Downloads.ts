import type { Annotation, AnnotationEdit } from './Annotations';
import type {
  ChartTarget,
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
  annotations?: Annotation[];
  pending?: (AnnotationEdit & { conflict?: true })[];
  /** Older downloads recorded a conflict without identifying the mark. */
  conflict?: boolean;
  generation?: string;
};

export function annotationKey(edit: AnnotationEdit) {
  return `${edit.chart.revisionId}:${edit.id}`;
}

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
  const annotations = snapshot.annotations?.filter((item) => revisions.has(item.revisionId));
  return {
    collection,
    charts,
    ...(annotations && { annotations }),
    preferences: displaySettings(collection, snapshot.preferences),
  };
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
  const tokens = new Set(current.annotationTokens);
  const annotations = download.annotations ?? [];
  return (
    download.collection.version !== current.version ||
    download.collection.entries.some((entry) => !revisions.has(entry.revisionId)) ||
    JSON.stringify(download.preferences) !== JSON.stringify(current.preferences) ||
    (!download.pending?.length &&
      (annotations.length !== tokens.size ||
        annotations.some((item) => !tokens.has(item.token)))) ||
    previous.length !== files.size ||
    previous.some((item) => !files.has(item.id))
  );
}

function samePin(chart: ChartTarget, target: ChartTarget) {
  return (
    chart.revisionId === target.revisionId &&
    chart.pin?.collectionId === target.pin?.collectionId &&
    chart.pin?.entryId === target.pin?.entryId
  );
}

function sameItems<T>(previous: T[] | undefined, next: T[] | undefined) {
  return (
    previous?.length === next?.length && !next?.some((item, index) => item !== previous?.[index])
  );
}

/**
 * Decides whether reconciling actually moved a download on.
 *
 * Everything `reconcile` can withdraw either shortens a list, replaces one of its
 * members or flips a flag, so a caller never has to name the fields it checks.
 * @param previous - The download as it was saved.
 * @param next - The reconciled download.
 * @returns Whether the reconciled value must replace the saved one.
 */
function withdrew(previous: Download, next: Download) {
  return (
    previous.conflict !== undefined ||
    previous.stale !== next.stale ||
    previous.files.size !== next.files.size ||
    !sameItems(previous.charts, next.charts) ||
    !sameItems(previous.annotations, next.annotations) ||
    !sameItems(previous.pending, next.pending)
  );
}

// A download never adopts new content in the background. Drop withdrawn material
// from storage even when the musician has not requested the new version yet.
export function reconcile(download: Download, manifest: DownloadManifest): Download {
  if (download.pending?.length && !manifest.annotationTargets) {
    throw new Error('Missing access check for pending annotations');
  }
  const revisions = new Set(manifest.revisions);
  const attachments = new Set(manifest.attachments);
  // Keep each untouched song, edit and mark as it was. Identity is what tells the
  // caller that nothing here moved on, so a field added below cannot slip past it.
  const charts = download.charts
    .filter((song) => revisions.has(song.revisionId))
    .map((song) => {
      const kept = song.attachments?.filter((item) => attachments.has(item.id));
      return kept?.length === song.attachments?.length ? song : { ...song, attachments: kept };
    });
  const files = new Map([...download.files].filter(([id]) => attachments.has(id)));
  // Authorize each queued edit against its original publication. A replacement
  // entry can prove access to that revision, but never changes the revision.
  const targets = new Map(manifest.annotationTargets?.map((item) => [item.chart.revisionId, item]));
  const pending = download.pending?.flatMap((edit) => {
    const target = targets.get(edit.chart.revisionId);
    const { mark } = edit;
    if (!target || (mark && mark.kind !== 'note' && !target.pdfs.includes(mark.attachmentId))) {
      return [];
    }
    return [samePin(edit.chart, target.chart) ? edit : { ...edit, chart: target.chart }];
  });
  const unsynced = new Map(pending?.map((edit) => [edit.token, edit.chart.revisionId]));
  const annotations = download.annotations?.filter(
    ({ revisionId, mark, token }) =>
      unsynced.get(token) === revisionId ||
      (revisions.has(revisionId) && (mark.kind === 'note' || attachments.has(mark.attachmentId))),
  );
  // The rejected edit may already have been pruned from an older download.
  // Replay surviving edits with their original tokens to identify actual conflicts.
  const { conflict: _legacyConflict, ...saved } = download;
  const next = {
    ...saved,
    charts,
    files,
    annotations,
    pending,
    stale: changed(download, manifest),
  };
  return withdrew(download, next) ? next : download;
}

export function belongsTo(download: Download, scope: DownloadScope) {
  return (
    download.scope.userId === scope.userId &&
    download.scope.churchId === scope.churchId &&
    download.scope.organizationId === scope.organizationId
  );
}

function matchesFile(blob: Blob, source: { size: number; contentType: string }) {
  return blob.size === source.size && blob.type === source.contentType;
}

export function withSavedFiles(download: Download, previous: Download): Download {
  if (!belongsTo(previous, download.scope) || previous.collection.id !== download.collection.id) {
    return download;
  }
  const saved = new Map(downloadFiles(previous.charts).map((item) => [item.id, item]));
  const files = new Map(download.files);
  // Only fill gaps in the authorized snapshot, never carry forward the old file list.
  for (const { id, revisionId, source } of downloadFiles(download.charts)) {
    if (source.kind === 'link' || files.has(id)) {
      continue;
    }
    const item = saved.get(id);
    const blob = previous.files.get(id);
    if (
      blob &&
      item?.revisionId === revisionId &&
      item.source.kind === source.kind &&
      item.source.objectKey === source.objectKey &&
      matchesFile(blob, item.source) &&
      matchesFile(blob, source) &&
      download.collection.entries.some((entry) => entry.revisionId === revisionId)
    ) {
      files.set(id, blob);
    }
  }
  return { ...download, files };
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
    if (blob && matchesFile(blob, source)) {
      files.set(item.id, blob);
    }
  }
  return files;
}

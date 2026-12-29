import { applyAnnotation, maxAnnotations } from '../../Annotations';
import type { AnnotationEdit } from '../../Annotations';
import type {
  CollectionDownloads,
  DownloadHost,
  DownloadScope,
  SongsActions,
} from '../../contracts';
import {
  annotationKey,
  belongsTo,
  downloadFiles,
  collectFiles,
  downloadContent,
  reconcile,
  changed,
  withSavedFiles,
} from '../../Downloads';
import type { Download } from '../../Downloads';
import { pdfAssets } from './PdfAssets';

const name = 'sundae.songs.downloads';

async function transaction<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
) {
  const opening = Promise.withResolvers<IDBDatabase>();
  const open = indexedDB.open(name, 1);
  open.onupgradeneeded = () => {
    const store = open.result.createObjectStore('collections', {
      keyPath: ['scope.userId', 'scope.organizationId', 'scope.churchId', 'collection.id'],
    });
    store.createIndex('user', 'scope.userId');
    store.createIndex('path', ['scope.userId', 'path']);
  };
  open.onsuccess = () => {
    opening.resolve(open.result);
  };
  open.addEventListener('error', () => {
    opening.reject(open.error ?? new Error('Storage unavailable'));
  });
  const database = await opening.promise;
  try {
    const result = Promise.withResolvers<T>();
    const tx = database.transaction('collections', mode, { durability: 'strict' });
    const request = run(tx.objectStore('collections'));
    tx.oncomplete = () => {
      result.resolve(request.result);
    };
    tx.addEventListener('abort', () => {
      result.reject(tx.error ?? new Error('Storage aborted'));
    });
    return await result.promise;
  } finally {
    database.close();
  }
}

function notify() {
  const channel = new BroadcastChannel(name);
  // oxlint-disable-next-line unicorn/require-post-message-target-origin -- BroadcastChannel is origin-scoped.
  channel.postMessage(null);
  channel.close();
}

export function observeDownloads(update: () => void) {
  const channel = new BroadcastChannel(name);
  channel.addEventListener('message', update);
  window.addEventListener('pageshow', update);
  return () => {
    channel.close();
    window.removeEventListener('pageshow', update);
  };
}

export async function savedCollections(host: DownloadHost): Promise<Download[]> {
  const user = host.account();
  if (!user) {
    return [];
  }
  const downloads: Download[] = await transaction('readonly', (store) =>
    store.index('path').getAll([user, host.workspace()]),
  );
  return host.account() === user ? downloads : [];
}

export async function clearDownloads() {
  await transaction('readwrite', (store) => store.clear());
  notify();
}

function key(scope: DownloadScope, id: string) {
  return [scope.userId, scope.organizationId, scope.churchId, id];
}

export async function removeDownload(download: Download) {
  await transaction('readwrite', (store) =>
    store.delete(key(download.scope, download.collection.id)),
  );
  notify();
}

// A delayed response must never reinsert a download after removal or overwrite a refresh.
async function changeSaved(
  previous: Download,
  change: (current: Download) => Download | 'remove' | 'skip',
) {
  let saved = false;
  await transaction('readwrite', (store) => {
    const request = store.get(key(previous.scope, previous.collection.id));
    request.onsuccess = () => {
      const current: Download | undefined = request.result;
      if (current?.savedAt !== previous.savedAt) {
        return;
      }
      const next = change(current);
      if (next === 'skip') {
        return;
      }
      saved = true;
      if (next === 'remove') {
        store.delete(key(previous.scope, previous.collection.id));
      } else {
        store.put({ ...next, generation: crypto.randomUUID() });
      }
    };
    return request;
  });
  if (saved) {
    notify();
  }
  return saved;
}

async function updateSaved(previous: Download, next?: Download) {
  return await changeSaved(previous, (current) =>
    current.generation === previous.generation ? (next ?? 'remove') : 'skip',
  );
}

// Keep an online edit on other saved copies of this revision too. Never replace
// an unsynced or independently changed mark.
export async function updateDownloadedAnnotations(host: CollectionDownloads, edit: AnnotationEdit) {
  if (host.account() !== host.scope.userId) {
    return;
  }
  const copies: Download[] = await transaction('readonly', (store) =>
    store.index('user').getAll(host.scope.userId),
  );
  for (const copy of copies) {
    if (
      !belongsTo(copy, host.scope) ||
      !copy.charts.some((item) => item.revisionId === edit.chart.revisionId)
    ) {
      continue;
    }
    const items = copy.annotations ?? [];
    const current = items.find(
      (item) => item.id === edit.id && item.revisionId === edit.chart.revisionId,
    );
    const pending = copy.pending?.some((item) => annotationKey(item) === annotationKey(edit));
    if ((current?.token ?? null) === edit.previous && !pending) {
      // oxlint-disable-next-line no-await-in-loop -- Write one collection with its files at a time.
      await updateSaved(copy, { ...copy, annotations: applyAnnotation(items, edit) });
    }
  }
}

export async function discardAnnotation(options: {
  host: DownloadHost;
  download: Download;
  edit: AnnotationEdit;
}) {
  const { host, download, edit } = options;
  const markKey = annotationKey(edit);
  return await changeSaved(download, (current) => {
    const edits = current.pending?.filter((item) => annotationKey(item) === markKey);
    // Never discard a newer edit made while the user was reviewing the conflict.
    if (
      host.account() !== current.scope.userId ||
      !edits?.[0]?.conflict ||
      edits.at(-1)?.token !== edit.token
    ) {
      return 'skip';
    }
    return {
      ...current,
      pending: current.pending?.filter((item) => annotationKey(item) !== markKey),
      annotations: applyAnnotation(current.annotations ?? [], { ...edit, mark: null }),
      stale: true,
    };
  });
}

async function replay(host: DownloadHost, download: Download) {
  const blocked = new Set<string>();
  for (const edit of download.pending ?? []) {
    const markKey = annotationKey(edit);
    if (edit.conflict || blocked.has(markKey)) {
      blocked.add(markKey);
      continue;
    }
    if (host.account() !== download.scope.userId) {
      return;
    }
    // oxlint-disable-next-line no-await-in-loop -- Each edit depends on its predecessor's token.
    const result = await host.saveAnnotation(download.scope, edit);
    // An enqueue can change the generation during the request. Only consume the
    // acknowledged head for this mark, preserving any edits appended to it.
    // oxlint-disable-next-line no-await-in-loop -- Commit progress before sending the next edit.
    const saved = await changeSaved(download, (current) => {
      const pending = current.pending ?? [];
      const index = pending.findIndex((item) => annotationKey(item) === markKey);
      const head = pending[index];
      if (head?.token !== edit.token) {
        return 'skip';
      }
      if (result !== 'ok') {
        return {
          ...current,
          pending: pending.with(index, { ...head, conflict: true }),
        };
      }
      return {
        ...current,
        pending: pending.toSpliced(index, 1),
        // An unpinned chart has no local copy to keep the mark against.
        annotations: edit.chart.pin
          ? current.annotations
          : current.annotations?.filter(
              (item) => item.revisionId !== edit.chart.revisionId || item.token !== edit.token,
            ),
      };
    });
    if (!saved) {
      return;
    }
    if (result !== 'ok') {
      blocked.add(markKey);
    }
  }
}

async function recheck(host: DownloadHost, previous: Download) {
  const { scope, collection } = previous;
  const pendingRevisions = [...new Set(previous.pending?.map((edit) => edit.chart.revisionId))];
  const access = await host.check({ scope, collection: collection.id, pendingRevisions });
  if (typeof access === 'string') {
    await updateSaved(previous);
    return;
  }
  // `reconcile` hands back the saved download untouched when nothing was withdrawn.
  const next = reconcile(previous, access);
  if (next !== previous && !(await updateSaved(previous, next))) {
    return;
  }
  await replay(host, next);
}

async function checkDownloads(host: DownloadHost) {
  const user = host.account();
  if (!user || !navigator.onLine) {
    return;
  }
  const keys = await transaction('readonly', (store) => store.index('user').getAllKeys(user));
  // Other tabs may have drained or removed the queue while we waited for the lock.
  await Promise.allSettled(
    keys.map(async (id) => {
      await navigator.locks.request(`${name}:${JSON.stringify(id)}`, async () => {
        const download: Download | undefined = await transaction('readonly', (store) =>
          store.get(id),
        );
        if (download && host.account() === user && navigator.onLine) {
          await recheck(host, download);
        }
      });
    }),
  );
}

async function checkConnection(host: DownloadHost) {
  // Network and storage errors do not establish that a download was revoked.
  await checkDownloads(host).catch(() => null);
}

export async function queueAnnotation(
  host: DownloadHost,
  download: Download,
  edit: AnnotationEdit,
) {
  const items = download.annotations ?? [];
  const annotations = applyAnnotation(items, edit);
  if (
    annotations.filter((item) => item.revisionId === edit.chart.revisionId).length > maxAnnotations
  ) {
    return 'invalid';
  }
  const pending = [...(download.pending ?? []), edit];
  if (
    host.account() !== download.scope.userId ||
    !(await updateSaved(download, { ...download, annotations, pending }))
  ) {
    return 'conflict';
  }
  if (navigator.onLine) {
    void checkConnection(host);
  }
  return 'ok';
}

export function watchDownloads(host: DownloadHost) {
  const check = async () => {
    await checkConnection(host);
  };
  void check();
  const timer = window.setInterval(() => {
    if (
      document.visibilityState === 'visible' &&
      document.querySelector('[data-songs-reader], [data-songs-download]')
    ) {
      void check();
    }
  }, 30_000);
  window.addEventListener('online', check);
  window.addEventListener('focus', check);
  return () => {
    window.clearInterval(timer);
    window.removeEventListener('online', check);
    window.removeEventListener('focus', check);
  };
}

export async function saveDownload(options: {
  host: CollectionDownloads;
  read: SongsActions['read'];
  id: string;
}) {
  const { host, id } = options;
  const path = host.workspace();
  const { scope } = host;
  const result = await options.read({ section: 'collections', collection: id });
  if (result.status !== 'ok') {
    throw new Error('Collection unavailable');
  }
  const content = downloadContent(result.snapshot, id);
  if (!content) {
    throw new Error('Collection removed');
  }

  if (host.workspace() !== path) {
    throw new Error('Workspace changed');
  }
  const hasPdf = downloadFiles(content.charts).some((item) => item.source.kind === 'pdf');
  await host.prepare(hasPdf ? Object.values(pdfAssets()) : []);
  const files = await collectFiles({
    ...content,
    read: async (item, entryId) => {
      if (item.source.kind === 'link') {
        throw new Error('Online only');
      }
      return await host.file({
        key: item.source.objectKey,
        chart: { revisionId: item.revisionId, pin: { collectionId: id, entryId } },
      });
    },
  });
  const access = await host.check({ scope, collection: id, preparing: true });
  const download = { ...content, files, scope, path, stale: false, savedAt: Date.now() };
  if (typeof access === 'string' || changed(download, access)) {
    throw new Error('Collection changed');
  }
  // Aborting is how an open transaction refuses the write, and it surfaces as a
  // generic storage failure. Keep the reason so the caller is not left guessing.
  let unsynced = false;
  try {
    await transaction('readwrite', (store) => {
      if (host.account() !== scope.userId) {
        throw new Error('Account changed');
      }
      const existing = store.get(key(scope, id));
      existing.onsuccess = () => {
        const current: Download | undefined = existing.result;
        if (current?.pending?.length) {
          unsynced = true;
          store.transaction.abort();
        } else {
          store.put(current ? withSavedFiles(download, current) : download);
        }
      };
      return existing;
    });
  } catch (error) {
    throw unsynced ? new Error('Unsynced edits') : error;
  }
  notify();
  return { savedAt: download.savedAt, manifest: access };
}

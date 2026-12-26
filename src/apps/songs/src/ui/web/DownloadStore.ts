import { applyAnnotation, maxAnnotations } from '../../Annotations';
import type { AnnotationEdit } from '../../Annotations';
import type {
  CollectionDownloads,
  DownloadHost,
  DownloadScope,
  SongsActions,
} from '../../contracts';
import {
  belongsTo,
  downloadFiles,
  collectFiles,
  downloadContent,
  reconcile,
  changed,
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
    const tx = database.transaction('collections', mode);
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
    store.index('path').getAll([user, window.location.pathname]),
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
async function updateSaved(previous: Download, next?: Download) {
  let saved = false;
  await transaction('readwrite', (store) => {
    const request = store.get(key(previous.scope, previous.collection.id));
    request.onsuccess = () => {
      if (
        request.result?.savedAt === previous.savedAt &&
        request.result.generation === previous.generation
      ) {
        saved = true;
        if (next) {
          store.put({ ...next, generation: crypto.randomUUID() });
        } else {
          store.delete(key(previous.scope, previous.collection.id));
        }
      }
    };
    return request;
  });
  if (saved) {
    notify();
  }
  return saved;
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
    if ((current?.token ?? null) === edit.previous && !copy.pending?.length) {
      // oxlint-disable-next-line no-await-in-loop -- Write one collection with its files at a time.
      await updateSaved(copy, { ...copy, annotations: applyAnnotation(items, edit) });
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
  const next = reconcile(previous, access);
  if (next.pending?.length && !previous.conflict && host.account() === scope.userId) {
    while (next.pending.length) {
      const [edit] = next.pending;
      if (!edit) {
        break;
      }
      // oxlint-disable-next-line no-await-in-loop -- Each edit depends on its predecessor's token.
      const result = await host.saveAnnotation(scope, edit).catch(() => null);
      if (result !== 'ok') {
        next.conflict = result !== null;
        break;
      }
      next.pending.shift();
      if (!edit.chart.pin) {
        next.annotations = next.annotations?.filter(
          (item) => item.revisionId !== edit.chart.revisionId || item.token !== edit.token,
        );
      }
    }
  }
  if (
    previous.stale !== next.stale ||
    previous.charts.length !== next.charts.length ||
    previous.files.size !== next.files.size ||
    previous.pending?.length !== next.pending?.length ||
    previous.conflict !== next.conflict ||
    downloadFiles(previous.charts).length !== downloadFiles(next.charts).length
  ) {
    await updateSaved(previous, next);
  }
}

async function checkDownloads(host: DownloadHost) {
  const user = host.account();
  if (!user || !navigator.onLine) {
    return;
  }
  const downloads: Download[] = await transaction('readonly', (store) =>
    store.index('user').getAll(user),
  );
  await Promise.allSettled(
    downloads.map(async (previous) => {
      await recheck(host, previous);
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
  const path = window.location.pathname;
  const { scope } = host;
  const result = await options.read({ section: 'collections', collection: id });
  if (result.status !== 'ok') {
    throw new Error('Collection unavailable');
  }
  const content = downloadContent(result.snapshot, id);
  if (!content) {
    throw new Error('Collection removed');
  }

  if (window.location.pathname !== path) {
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
  await transaction('readwrite', (store) => {
    if (host.account() !== scope.userId) {
      throw new Error('Account changed');
    }
    const existing = store.get(key(scope, id));
    existing.onsuccess = () => {
      if (existing.result?.pending?.length) {
        store.transaction.abort();
      } else {
        store.put(download);
      }
    };
    return existing;
  });
  notify();
}

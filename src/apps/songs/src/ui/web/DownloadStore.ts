import type {
  CollectionDownloads,
  DownloadHost,
  DownloadScope,
  SongsActions,
} from '../../contracts';
import { changed, downloadFiles, collectFiles, downloadContent, reconcile } from '../../Downloads';
import type { Download } from '../../Downloads';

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
  await transaction('readwrite', (store) => {
    const request = store.get(key(previous.scope, previous.collection.id));
    request.onsuccess = () => {
      if (request.result?.savedAt === previous.savedAt) {
        if (next) {
          store.put(next);
        } else {
          store.delete(key(previous.scope, previous.collection.id));
        }
      }
    };
    return request;
  });
  notify();
}

async function recheck(host: DownloadHost, previous: Download) {
  const { scope, collection } = previous;
  const access = await host.check({ scope, collection: collection.id });
  if (typeof access === 'string') {
    await updateSaved(previous);
  } else if (changed(previous, access) || previous.stale) {
    const next = reconcile(previous, access);
    if (
      previous.stale !== next.stale ||
      previous.charts.length !== next.charts.length ||
      previous.files.size !== next.files.size ||
      downloadFiles(previous.charts).length !== downloadFiles(next.charts).length
    ) {
      await updateSaved(previous, next);
    }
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

export function watchDownloads(host: DownloadHost) {
  async function check() {
    // Network and storage errors do not establish that a download was revoked.
    await checkDownloads(host).catch(() => null);
  }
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
  await host.prepare();
  const files = await collectFiles({
    ...content,
    read: async (item, entryId) => {
      if (item.source.kind === 'link') {
        throw new Error('Online only');
      }
      return await host.file(item.source.objectKey, {
        revisionId: item.revisionId,
        pin: { collectionId: id, entryId },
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
    return store.put(download);
  });
  notify();
}

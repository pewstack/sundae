import type { DownloadHost, DownloadManifest } from '@sundae/app-songs/contracts';
import { routing } from '@/libs/I18nRouting';

const locales: readonly string[] = routing.locales;

/**
 * Names the workspace a saved download belongs to.
 *
 * `localePrefix` is `as-needed`, so the same page is reached with and without a
 * locale segment. Drop it: otherwise changing language hides every download
 * saved under the other address, leaving it unreadable and impossible to remove.
 * @param pathname - Path of the page holding the download.
 * @returns The path without its locale segment.
 */
export function workspacePath(pathname: string) {
  const [, first, ...rest] = pathname.split('/');
  return first !== undefined && locales.includes(first) ? `/${rest.join('/')}` : pathname;
}

export const downloadHost: DownloadHost = {
  workspace: () => workspacePath(window.location.pathname),
  account: () =>
    document.cookie
      .split('; ')
      .find((pair) => pair.startsWith('sundae.songs='))
      ?.slice('sundae.songs='.length),
  saveAnnotation: async (scope, edit) => {
    const response = await fetch('/api/songs/annotations', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'X-Organization-Id': scope.organizationId,
        'X-Church-Id': scope.churchId,
        'X-User-Id': scope.userId,
      },
      body: JSON.stringify(edit),
    });
    switch (response.status) {
      case 204: {
        return 'ok';
      }
      case 409: {
        return 'conflict';
      }
      case 400: {
        return 'invalid';
      }
      case 403: {
        return 'unavailable';
      }
      default: {
        throw new Error('Annotation save failed');
      }
    }
  },
  check: async ({ scope, collection, preparing, pendingRevisions }) => {
    const response = await fetch('/api/songs/offline', {
      cache: 'no-store',
      ...(pendingRevisions?.length && { method: 'POST', body: JSON.stringify(pendingRevisions) }),
      headers: {
        ...(pendingRevisions?.length && { 'Content-Type': 'application/json' }),
        'X-Organization-Id': scope.organizationId,
        'X-Church-Id': scope.churchId,
        'X-User-Id': scope.userId,
        'X-Collection-Id': collection,
        ...(preparing && { 'X-Prepare-Download': '1' }),
      },
    });
    switch (response.status) {
      case 200: {
        const manifest: DownloadManifest = await response.json();
        return manifest;
      }
      case 401: {
        return 'signedOut';
      }
      case 403: {
        return 'forbidden';
      }
      case 404: {
        return 'removed';
      }
      default: {
        throw new Error('Download check failed');
      }
    }
  },
};

export async function prepareReader(assets: string[]) {
  const scope = window.location.pathname;
  const script = `/api/songs/worker?scope=${encodeURIComponent(scope)}`;
  const registration = await navigator.serviceWorker.register(script, { scope });
  const reader = await fetch(`/${document.documentElement.lang}/songs-offline.html`, {
    credentials: 'omit',
    redirect: 'error',
    cache: 'no-store',
  });
  const page = new DOMParser().parseFromString(await reader.clone().text(), 'text/html');
  if (!reader.ok || !page.querySelector('[data-songs-reader]')) {
    throw new Error('Reader unavailable');
  }

  const urls = new Set(assets);
  for (const element of page.querySelectorAll('script[src], link[href]')) {
    const source = element.getAttribute('src') ?? element.getAttribute('href');
    if (source?.startsWith('/_next/static/')) {
      urls.add(source);
    }
  }
  const url = new URL(scope, window.location.origin).href;
  const cache = await caches.open(`sundae.songs.reader:${url}`);
  await cache.addAll([...urls]);
  await cache.put(url, reader);
  if (!registration.active) {
    // The dashboard may have entered this URL with pushState, outside the
    // worker's scope at page load. Wait on this registration specifically.
    const worker = registration.installing ?? registration.waiting;
    if (!worker) {
      throw new Error('Reader installation failed');
    }
    const { promise, resolve, reject } = Promise.withResolvers<boolean>();
    const installed = () => {
      if (worker?.state === 'activated') {
        resolve(true);
      } else if (worker?.state === 'redundant') {
        reject(new Error('Reader installation failed'));
      }
    };
    worker.addEventListener('statechange', installed);
    installed();
    await promise;
  }
}

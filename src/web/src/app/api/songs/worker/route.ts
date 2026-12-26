// Each registration covers one church's Collections URL. No dashboard HTML,
// action, API, or storage response ever enters the browser's Cache Storage.
const worker = `
const scope = self.registration.scope;
const cacheName = 'sundae.songs.reader:' + scope;
self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.mode === 'navigate' && url.origin + url.pathname === scope) {
    event.respondWith(fetch(request).catch(async () => {
      const cache = await caches.open(cacheName);
      return await cache.match(scope) || Response.error();
    }));
  } else if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(caches.open(cacheName).then(async (cache) =>
      await cache.match(request) || fetch(request)
    ));
  }
});
`;

export function GET(request: Request) {
  const scope = new URL(request.url).searchParams.get('scope');
  if (!scope || !/^\/(?:[a-zA-Z-]+\/)?[\w~-]+\/[\w~-]+\/songs\/collections$/u.test(scope)) {
    return new Response(null, { status: 400 });
  }
  return new Response(worker, {
    headers: {
      'Content-Type': 'text/javascript',
      'Cache-Control': 'no-cache',
      'Service-Worker-Allowed': scope,
    },
  });
}

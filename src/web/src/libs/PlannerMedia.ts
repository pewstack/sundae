import { churchOwnerType } from '@sundae/app-churches/storage';
import { organizationOwnerType } from '@sundae/app-organizations/storage';
import { plannerApp } from '@sundae/app-planner/definition';
import { readMediaObject } from '@sundae/app-planner/queries';
import { buildObjectKey } from '@sundae/libs/storage/keys';
import type { ObjectKeyParts } from '@sundae/libs/storage/keys';
import { appCatalog } from '@/libs/Apps';
import { getSession } from '@/libs/Auth';
import { db } from '@/libs/DB';
import { storage } from '@/libs/Storage';

function byteRange(value: string, size: number) {
  const match = /^bytes=(\d*)-(\d*)$/iu.exec(value.trim());
  if (!match || (!match[1] && !match[2])) {
    return null;
  }
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  return start <= end ? { start, end } : null;
}

async function authorizedFile(parts: ObjectKeyParts) {
  const [organization, church, ...rest] = parts.owners;
  if (
    !appCatalog.offers(plannerApp.id) ||
    organization?.type !== organizationOwnerType ||
    church?.type !== churchOwnerType ||
    rest.length
  ) {
    return null;
  }
  const session = await getSession();
  return (
    session &&
    (await readMediaObject({
      db,
      userId: session.user.id,
      churchId: church.id,
      organizationId: organization.id,
      id: parts.name,
    }))
  );
}

export async function servePlannerMedia(request: Request, parts: ObjectKeyParts) {
  const headers = new Headers({
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'self'; object-src 'self'",
  });
  const missing = () => new Response(null, { headers, status: 404 });
  const file = await authorizedFile(parts);
  if (!file) {
    return missing();
  }
  const { size, filename, contentType } = file;
  const requested = request.headers.get('range');
  const range = requested === null ? undefined : byteRange(requested, size);
  headers.set('Accept-Ranges', 'bytes');
  if (range === null) {
    headers.set('Content-Range', `bytes */${size}`);
    return new Response(null, { status: 416, headers });
  }
  const object = await storage.get(buildObjectKey(parts), range);
  const length = range ? range.end - range.start + 1 : size;
  if (!object || (object.size !== undefined && object.size !== length)) {
    await object?.body.cancel();
    return missing();
  }
  if (range) {
    headers.set('Content-Range', `bytes ${range.start}-${range.end}/${size}`);
  }
  const download =
    contentType === 'application/octet-stream' || new URL(request.url).searchParams.has('download');
  const name = encodeURIComponent(filename)
    .replaceAll("'", '%27')
    .replaceAll('(', '%28')
    .replaceAll(')', '%29')
    .replaceAll('*', '%2A');
  headers.set(
    'Content-Disposition',
    `${download ? 'attachment' : 'inline'}; filename*=UTF-8''${name}`,
  );
  headers.set('Content-Type', contentType);
  headers.set('Content-Length', String(length));
  if (request.method === 'HEAD') {
    await object.body.cancel();
  }
  return new Response(request.method === 'HEAD' ? null : object.body, {
    headers,
    status: range ? 206 : 200,
  });
}

import { parseObjectKey } from '@sundae/libs/storage/keys';
import { NextResponse } from 'next/server';
import { storage } from '@/libs/Storage';
import { canReadObject } from '@/libs/StorageAccess';

/** A key names its own contents, so what it holds never changes under a reader. */
const immutable = 'private, max-age=31536000, immutable';

/**
 * Serves one stored object to whoever the key says may read it.
 *
 * Objects are streamed through the application rather than linked to directly:
 * a self-hosted deployment keeps its storage off the public network, and a
 * signed link would hand out access that outlives the session it came from.
 * A key that cannot be read and a key that holds nothing both answer 404, so
 * the route never reveals which objects exist.
 * @param _request The incoming request.
 * @param props Route parameters.
 * @param props.params The key, split on the slashes of the path.
 * @returns The object, or an empty 404.
 */
export const GET = async (_request: Request, props: { params: Promise<{ key: string[] }> }) => {
  const params = await props.params;
  const key = params.key.join('/');
  const parts = parseObjectKey(key);

  if (!parts || !(await canReadObject(parts))) {
    return new NextResponse(null, { status: 404 });
  }

  const object = await storage.get(key);
  if (!object) {
    return new NextResponse(null, { status: 404 });
  }

  return new NextResponse(object.body, {
    headers: {
      'Content-Type': object.contentType ?? 'application/octet-stream',
      'Cache-Control': immutable,
      // The bytes are an image whatever the type says, and are never a page.
      'Content-Disposition': 'inline',
      'X-Content-Type-Options': 'nosniff',
    },
  });
};

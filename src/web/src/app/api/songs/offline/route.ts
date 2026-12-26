import { pendingRevisionsSchema, readDownloadManifest } from '@sundae/app-songs/queries';
import { NextResponse } from 'next/server';
import { getSession } from '@/libs/Auth';
import { getSongsChurchAccess } from '@/libs/SongsAccess';

async function check(request: Request, pendingRevisions?: string[]) {
  const organizationId = request.headers.get('x-organization-id');
  const churchId = request.headers.get('x-church-id');
  const userId = request.headers.get('x-user-id');
  const collectionId = request.headers.get('x-collection-id');
  const session = await getSession();
  if (!session || session.user.id !== userId) {
    return new Response(null, { status: 401 });
  }
  if (!organizationId || !churchId || !collectionId) {
    return new Response(null, { status: 400 });
  }
  const access = await getSongsChurchAccess({ organizationId, churchId, userId });
  if (!access) {
    return new Response(null, { status: 403 });
  }
  const manifest = await readDownloadManifest({ ...access, collectionId, pendingRevisions });
  if (!manifest) {
    return new Response(null, { status: 404 });
  }

  const response = NextResponse.json(manifest, {
    headers: { 'Cache-Control': 'private, no-store' },
  });
  // This readable marker only selects local data. It never authenticates a request.
  if (request.headers.has('x-prepare-download')) {
    response.cookies.set('sundae.songs', userId, {
      expires: session.session.expiresAt,
      sameSite: 'lax',
      path: '/',
    });
  }
  return response;
}

export async function GET(request: Request) {
  return await check(request);
}

// Up to one revision ID per saved entry can exceed the URL and header limits.
export async function POST(request: Request) {
  const size = Number(request.headers.get('content-length'));
  if (!Number.isSafeInteger(size) || size <= 0 || size > 32_768) {
    return new Response(null, { status: 400 });
  }
  const pending = pendingRevisionsSchema.safeParse(await request.json().catch(() => null));
  if (!pending.success) {
    return new Response(null, { status: 400 });
  }
  return await check(request, pending.data);
}

import { readDownloadManifest } from '@sundae/app-songs/queries';
import { NextResponse } from 'next/server';
import { getSession } from '@/libs/Auth';
import { getSongsChurchAccess } from '@/libs/SongsAccess';

export async function GET(request: Request) {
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
  const manifest = await readDownloadManifest({ ...access, collectionId });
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

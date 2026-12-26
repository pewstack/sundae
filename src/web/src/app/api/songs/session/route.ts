import { syncSession } from '@sundae/app-songs/queries';
import { appRuntime } from '@/libs/AppRuntime';
import { Env } from '@/libs/Env';
import { getSongsChurchAccess } from '@/libs/SongsAccess';

export async function POST(request: Request) {
  const { origin } = new URL(Env.NEXT_PUBLIC_APP_URL ?? request.url);
  const organizationId = request.headers.get('x-organization-id');
  const churchId = request.headers.get('x-church-id');
  const userId = request.headers.get('x-user-id');
  if (request.headers.get('origin') !== origin || !organizationId || !churchId || !userId) {
    return new Response(null, { status: 403 });
  }
  const size = Number(request.headers.get('content-length'));
  if (!Number.isSafeInteger(size) || size <= 0 || size > 1024) {
    return new Response(null, { status: 400 });
  }
  const access = await getSongsChurchAccess({ organizationId, churchId, userId });
  if (!access) {
    return new Response(null, { status: 403 });
  }
  const body: unknown = await request.json().catch(() => null);
  try {
    const result = await syncSession({ ...access, request: body });
    return Response.json(result, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch {
    appRuntime.logger.error('Songs session request failed', { churchId });
    return new Response(null, { status: 500 });
  }
}

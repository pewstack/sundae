import { maxAttachmentBytes } from '@sundae/app-songs/contracts';
import { changeSongAttachment } from '@sundae/app-songs/queries';
import { appRuntime } from '@/libs/AppRuntime';
import { Env } from '@/libs/Env';
import { getSongsChurchAccess } from '@/libs/SongsAccess';

// Keep the larger multipart allowance local to authorized Songs writes.
export async function PUT(request: Request) {
  const { origin } = new URL(Env.NEXT_PUBLIC_APP_URL ?? request.url);
  const organizationId = request.headers.get('x-organization-id');
  const churchId = request.headers.get('x-church-id');
  const userId = request.headers.get('x-user-id');
  if (request.headers.get('origin') !== origin || !organizationId || !churchId || !userId) {
    return new Response(null, { status: 403 });
  }
  const access = await getSongsChurchAccess({ organizationId, churchId, userId });
  if (!access?.canEdit) {
    return new Response(null, { status: 404 });
  }

  const size = Number(request.headers.get('content-length'));
  if (!Number.isSafeInteger(size) || size <= 0 || size > maxAttachmentBytes + 16_384) {
    return new Response(null, { status: 413 });
  }
  const form = await request.formData().catch(() => null);
  if (!form) {
    return new Response(null, { status: 400 });
  }
  try {
    const result = await changeSongAttachment({
      runtime: appRuntime,
      organizationId,
      churchId,
      canEdit: access.canEdit,
      change: Object.fromEntries(form),
    });
    const statuses = { ok: 204, invalid: 400, unavailable: 404, full: 409 };
    return new Response(null, { status: statuses[result] });
  } catch {
    appRuntime.logger.error('Songs attachment change failed', { churchId });
    return new Response(null, { status: 500 });
  }
}

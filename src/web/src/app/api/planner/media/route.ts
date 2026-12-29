import { mediaLimit } from '@sundae/app-planner/contracts';
import { plannerApp } from '@sundae/app-planner/definition';
import { uploadMedia } from '@sundae/app-planner/queries';
import { appRuntime } from '@/libs/AppRuntime';
import { appCatalog } from '@/libs/Apps';
import { getSession } from '@/libs/Auth';
import { getBaseUrl } from '@/utils/Helpers';

export async function POST(request: Request) {
  const { headers, body } = request;
  if (!appCatalog.offers(plannerApp.id) || headers.get('origin') !== new URL(getBaseUrl()).origin) {
    return new Response(null, { status: 404 });
  }
  const session = await getSession();
  const churchId = headers.get('x-planner-church');
  if (!session || headers.get('x-planner-user') !== session.user.id || !churchId) {
    return new Response(null, { status: 404 });
  }
  // Send a raw File, not a multipart server action. Bound the declared and streamed sizes.
  const size = Number(headers.get('content-length'));
  if (!body || !Number.isSafeInteger(size) || size < 1 || size > mediaLimit) {
    return new Response(null, { status: 413 });
  }
  try {
    const result = await uploadMedia({
      db: appRuntime.db,
      storage: appRuntime.storage,
      churchId,
      userId: session.user.id,
      body,
      input: {
        size,
        filename: decodeURIComponent(headers.get('x-planner-filename') ?? ''),
        assetId: headers.get('x-planner-asset') ?? undefined,
      },
    });
    if (result === 'unavailable') {
      return new Response(null, { status: 404 });
    }
    return new Response(null, { status: result === 'ok' ? 201 : 415 });
  } catch (error) {
    if (error instanceof URIError) {
      return new Response(null, { status: 400 });
    }
    appRuntime.logger.error('Planner upload failed');
    return new Response(null, { status: 503 });
  }
}

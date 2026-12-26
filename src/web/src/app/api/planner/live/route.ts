import { changeLive, readLive } from '@sundae/app-planner/queries';
import * as z from 'zod';
import { resolveLiveAccess } from '@/libs/PlannerAccess';
import { getBaseUrl } from '@/utils/Helpers';

const headers = { 'Cache-Control': 'private, no-store' };

// Inspect only the fields needed for access. Planner validates the complete poll or command.
const message = z.strictObject({
  ticket: z.string(),
  input: z.looseObject({
    serviceId: z.uuid(),
    start: z.int(),
    command: z.looseObject({ type: z.string() }).optional(),
  }),
});

export async function POST(request: Request) {
  if (request.headers.get('origin') !== new URL(getBaseUrl()).origin) {
    return new Response(null, { status: 404, headers });
  }
  const parsed = message.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return new Response(null, { status: 400, headers });
  }
  const { ticket, input } = parsed.data;
  try {
    const access = await resolveLiveAccess(ticket);
    if (input.command) {
      if (
        !access ||
        access.monitor ||
        access.audience !== 'backstage' ||
        (input.command.type !== 'reply' && !access.rights.canDirect)
      ) {
        return Response.json('unavailable', { headers });
      }
      return Response.json(await changeLive({ ...access, input }), { headers });
    }
    const monitor = access?.monitor;
    if (
      !access ||
      (monitor && (monitor.serviceId !== input.serviceId || monitor.start !== input.start))
    ) {
      return Response.json(null, { headers });
    }
    return Response.json(await readLive({ ...access, input }), { headers });
  } catch {
    // Keep private board data, cues and database parameters out of errors.
    return new Response(null, { status: 503, headers });
  }
}

import { timingSafeEqual } from 'node:crypto';
import { plannerApp } from '@sundae/app-planner/definition';
import { deliverNotifications, scheduleNotifications } from '@sundae/app-planner/queries';
import { appRuntime } from '@/libs/AppRuntime';
import { appCatalog } from '@/libs/Apps';
import { sendEmail } from '@/libs/Email';
import { Env } from '@/libs/Env';
import { routing } from '@/libs/I18nRouting';
import { renderNotice, sendPush } from '@/libs/PlannerNotifications';

export async function POST(request: Request) {
  const secret = Env.PLANNER_JOB_SECRET;
  const header = Buffer.from(request.headers.get('authorization') ?? '');
  const expected = Buffer.from(`Bearer ${secret}`);
  if (
    !secret ||
    !appCatalog.offers(plannerApp.id) ||
    header.length !== expected.length ||
    !timingSafeEqual(header, expected)
  ) {
    return new Response(null, { status: 404 });
  }
  try {
    const { db } = appRuntime;
    await scheduleNotifications({ db });
    const result = await deliverNotifications({
      db,
      defaultLocale: routing.defaultLocale,
      render: renderNotice,
      push: sendPush,
      dispatch: async ({ to, idempotencyKey, email }, canRetry) =>
        email ? await sendEmail({ ...email, to, idempotencyKey }, canRetry) : 'failed',
    });
    return Response.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    appRuntime.logger.error('Planner notification job failed');
    return new Response(null, { status: 503 });
  }
}

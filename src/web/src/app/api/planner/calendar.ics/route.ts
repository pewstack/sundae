import { plannerApp } from '@sundae/app-planner/definition';
import { loadMessages } from '@sundae/app-planner/locales';
import { calendarText, readCalendar } from '@sundae/app-planner/queries';
import { hasLocale } from 'next-intl';
import { appRuntime } from '@/libs/AppRuntime';
import { appCatalog } from '@/libs/Apps';
import { routing } from '@/libs/I18nRouting';

const headers = {
  'Cache-Control': 'private, no-store, max-age=0',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow',
  'X-Content-Type-Options': 'nosniff',
};

export async function GET(request: Request) {
  const tokens = new URL(request.url).searchParams.getAll('token');
  try {
    const feed =
      appCatalog.offers(plannerApp.id) &&
      tokens.length === 1 &&
      (await readCalendar(appRuntime.db, tokens[0] ?? ''));
    if (!feed) {
      return new Response(null, { status: 404, headers });
    }
    const locale = hasLocale(routing.locales, feed.locale) ? feed.locale : routing.defaultLocale;
    const { Planner } = await loadMessages(locale);
    return new Response(calendarText(feed.events, Planner), {
      headers: { ...headers, 'Content-Type': 'text/calendar; charset=utf-8' },
    });
  } catch {
    // Never log a request URL, assignment data or query parameters.
    return new Response(null, { status: 503, headers });
  }
}

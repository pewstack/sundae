import { sundaeConfig } from '@sundae/config';
import { getSessionCookie } from 'better-auth/cookies';
import createMiddleware from 'next-intl/middleware';
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { exceedsActionLimit } from './libs/ActionBody';
import { isDashboardPath } from './libs/DashboardPaths';
import { routing } from './libs/I18nRouting';

const handleI18nRouting = createMiddleware(routing);

export default async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const locale = routing.locales.find(
    (item) => pathname === `/${item}` || pathname.startsWith(`/${item}/`),
  );
  const prefix = locale ? `/${locale}` : '';
  const path = pathname.slice(prefix.length) || '/';

  if (isDashboardPath(path)) {
    if (!getSessionCookie(request)) {
      const signIn = new URL(`${prefix}/sign-in`, request.url);
      if (path !== '/' || search) {
        signIn.searchParams.set('returnTo', path + search);
      }
      return NextResponse.redirect(signIn);
    }
    // Preserve the link even when the session cookie has expired on the server.
    request.headers.set('x-dashboard-path', path + search);
  }

  // Next configures one limit for all actions. Only the plan editor needs more than 1 MiB.
  if (request.method === 'POST') {
    const planner =
      sundaeConfig.settings.apps.includes('planner') && /^\/[^/]+\/[^/]+\/planner\/?$/u.test(path);
    if (await exceedsActionLimit(request, { planner })) {
      return new NextResponse(null, { status: 413 });
    }
  }

  // The sign-up page verifies the invitation against the database.
  if (
    /^\/sign-up\/?$/u.test(path) &&
    !sundaeConfig.settings.allowSignup &&
    !request.nextUrl.searchParams.has('invitation')
  ) {
    return NextResponse.redirect(new URL(`${prefix}/sign-in`, request.url));
  }

  return handleI18nRouting(request);
}

export const config = {
  // Exclude whole system segments, leaving organization names like "apiary" routable.
  matcher: '/((?!(?:_next|_vercel|monitoring|api)(?:/|$)|.*\\..*).*)',
};

import { getSessionCookie } from 'better-auth/cookies';
import createMiddleware from 'next-intl/middleware';
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { routing } from './libs/I18nRouting';

const handleI18nRouting = createMiddleware(routing);

const protectedRoutePattern = /^(?:\/[a-z]{2})?\/dashboard(?:\/.*)?$/u;

export default function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (protectedRoutePattern.test(pathname) && !getSessionCookie(request)) {
    const locale = pathname.match(/^(\/[a-z]{2})\/dashboard/u)?.at(1) ?? '';
    return NextResponse.redirect(new URL(`${locale}/sign-in`, request.url));
  }

  return handleI18nRouting(request);
}

export const config = {
  // Match all pathnames except for
  // - … if they start with `/_next`, `/_vercel` or `monitoring`
  // - … the ones containing a dot (e.g. `favicon.ico`)
  matcher: '/((?!_next|_vercel|monitoring|api|.*\\..*).*)',
};

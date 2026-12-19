import { sundaeConfig } from '@sundae/config';
import { getSessionCookie } from 'better-auth/cookies';
import createMiddleware from 'next-intl/middleware';
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { routing } from './libs/I18nRouting';

const handleI18nRouting = createMiddleware(routing);

const protectedRoutePattern = /^(?:\/[a-z]{2})?\/dashboard(?:\/.*)?$/u;

const signUpRoutePattern = /^(?:\/[a-z]{2})?\/sign-up\/?$/u;

/** Matches the landing page, with or without a locale prefix. */
const landingRoutePattern = new RegExp(`^(?:/(?:${routing.locales.join('|')}))?/?$`, 'u');

/**
 * Reads the locale prefix a path carries.
 * @param pathname Path to read.
 * @returns The prefix, such as `/fr`, or an empty string when the path carries none.
 */
const localePrefixOf = (pathname: string) => pathname.match(/^\/[a-z]{2}(?=\/|$)/u)?.at(0) ?? '';

export default function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const locale = localePrefixOf(pathname);

  if (landingRoutePattern.test(pathname)) {
    return NextResponse.redirect(new URL(`${locale}/dashboard`, request.url));
  }

  if (protectedRoutePattern.test(pathname) && !getSessionCookie(request)) {
    return NextResponse.redirect(new URL(`${locale}/sign-in`, request.url));
  }

  // A closed deployment still lets an invitation create the account it was
  // sent to. Whether the invitation is real is for the page to say: this runs
  // before the database is in reach.
  if (
    signUpRoutePattern.test(pathname) &&
    !sundaeConfig.settings.allowSignup &&
    !request.nextUrl.searchParams.has('invitation')
  ) {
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

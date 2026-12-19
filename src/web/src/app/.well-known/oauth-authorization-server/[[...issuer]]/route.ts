// Relative rather than `@/`: the type-aware linter does not resolve the alias
// inside a dot-directory, which is where Next.js wants a well-known route.
import { auth } from '../../../../libs/Auth';

// RFC 8414 inserts the issuer's path into the well-known URL, so a client that
// reads `authorization_servers` from the protected resource metadata looks for
// `https://host/.well-known/oauth-authorization-server/api/auth`. Better Auth
// also serves the OpenID-style path under its own base path; both reach the
// same document.
export const GET = async (request: Request) => await auth.handler(request);
export const HEAD = GET;

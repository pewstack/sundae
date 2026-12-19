// Relative rather than `@/`: the type-aware linter does not resolve the alias
// inside a dot-directory, which is where Next.js wants a well-known route.
import { auth } from '../../../../libs/Auth';

// RFC 9728 puts the metadata for `https://host/api/mcp` at
// `https://host/.well-known/oauth-protected-resource/api/mcp`, which is the
// origin root rather than under Better Auth's `/api/auth` base path. The
// plugin matches on the request's own path, so handing the request over
// unchanged is all this route does.
export const GET = async (request: Request) => await auth.handler(request);
export const HEAD = GET;

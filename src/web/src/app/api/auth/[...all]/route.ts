import { toNextJsHandler } from 'better-auth/next-js';
import { auth } from '@/libs/Auth';

const handler = toNextJsHandler(auth);
export const { GET } = handler;

// Match the segment rather than each method, so a social or passkey sign-in
// added later cannot leave one reader's download marker behind for the next.
const identityChange = /\/sign-(?:in|up|out)(?:\/|$)/u;

export async function POST(request: Request) {
  const response = await handler.POST(request);
  if (response.ok && identityChange.test(new URL(request.url).pathname)) {
    response.headers.append('Set-Cookie', 'sundae.songs=; Max-Age=0; Path=/; SameSite=Lax');
  }
  return response;
}

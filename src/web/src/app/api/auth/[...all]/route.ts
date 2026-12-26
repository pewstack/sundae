import { toNextJsHandler } from 'better-auth/next-js';
import { auth } from '@/libs/Auth';

const handler = toNextJsHandler(auth);
export const { GET } = handler;

export async function POST(request: Request) {
  const response = await handler.POST(request);
  if (
    response.ok &&
    /\/(?:sign-out|sign-in\/email|sign-up\/email)$/u.test(new URL(request.url).pathname)
  ) {
    response.headers.append('Set-Cookie', 'sundae.songs=; Max-Age=0; Path=/; SameSite=Lax');
  }
  return response;
}

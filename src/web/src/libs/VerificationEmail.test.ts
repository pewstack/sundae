import { betterAuth } from 'better-auth';
import { createTranslator } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import { describe, expect, it, vi } from 'vitest';
import { loadMessages } from '@/locales';
import { auth } from './Auth';
import { sendEmail } from './Email';

vi.mock(import('./Email'), () => ({
  emailConfigured: true,
  sendEmail: vi.fn<typeof sendEmail>(),
}));
vi.mock(import('next-intl/server'));

const baseURL = 'https://example.org';
const credentials = { email: 'member@example.org', password: 'a-test-password' };

async function account() {
  vi.mocked(sendEmail).mockReset().mockResolvedValue('sent');
  vi.mocked(getTranslations<'VerificationEmail'>).mockImplementation(async (options) => {
    const locale = options?.locale ?? 'en';
    return createTranslator({
      locale,
      namespace: 'VerificationEmail',
      messages: await loadMessages(locale),
    });
  });
  // Let Better Auth keep users and sessions in memory for this test.
  const server = betterAuth({ ...auth.options, baseURL, database: undefined });
  const signup = await server.api.signUpEmail({ body: { ...credentials, name: 'Private name' } });
  const signin = await server.api.signInEmail({ body: credentials, asResponse: true });
  const cookie = signin.headers.get('set-cookie')?.split(';')[0] ?? '';
  const request = async (email = credentials.email, session = cookie) =>
    await server.handler(
      new Request(`${baseURL}/api/auth/send-verification-email`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept-Language': 'fr',
          origin: baseURL,
          cookie: session,
        },
        body: JSON.stringify({ email, callbackURL: '/private-org/north/planner/my-schedule' }),
      }),
    );
  return { signup, cookie, request, server };
}

describe('Account email verification', () => {
  it('keeps password sign-up and sign-in independent of verification', async () => {
    const { signup, cookie } = await account();

    expect(signup.token).toBeTruthy();
    expect(signup.user.emailVerified).toBeFalsy();
    expect(cookie).toBeTruthy();
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it('rejects anonymous requests and requests for another address', async () => {
    const { request } = await account();
    const anonymous = await request(credentials.email, '');
    const other = await request('other@example.org');

    expect(anonymous.status).toBe(401);
    expect(other.status).toBe(400);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it('reports delivery failure and omits the private callback from the message', async () => {
    const { request } = await account();
    vi.mocked(sendEmail).mockResolvedValueOnce('failed');
    const failed = await request();

    expect(failed.ok).toBeFalsy();

    const sent = await request();

    expect(sent.ok).toBeTruthy();

    const message = vi.mocked(sendEmail).mock.calls[1]?.[0];

    expect(message?.to).toBe(credentials.email);
    expect(message?.subject).toBe('Vérifiez votre adresse e-mail');
    expect(message?.text).not.toMatch(/private|north|planner/iu);
  });

  it('verifies the address without signing in and stops further sends', async () => {
    const { cookie, request, server } = await account();
    await request();
    const message = vi.mocked(sendEmail).mock.calls[0]?.[0];
    const link = new URL(message?.text.split('\n').at(-1) ?? '');
    const verified = await server.handler(new Request(link));

    expect(verified.headers.get('location')).toBe('/');
    expect(verified.headers.has('set-cookie')).toBeFalsy();

    const current = await server.api.getSession({ headers: new Headers({ cookie }) });

    expect(current?.user.emailVerified).toBeTruthy();

    const duplicate = await request();

    expect(duplicate.status).toBe(400);
    expect(sendEmail).toHaveBeenCalledOnce();
  });
});

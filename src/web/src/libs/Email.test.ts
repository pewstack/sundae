import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const message = {
  to: 'guest@example.org',
  subject: 'Invitation',
  text: 'Join North Church.',
  idempotencyKey: 'invite/123',
};

describe('Email configuration', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('BETTER_AUTH_SECRET', 'test-only-secret-for-email-configuration');
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://app.example.org');
    vi.stubEnv('STORAGE_DRIVER', 'file');
    vi.stubEnv('EMAIL_DRIVER', '');
    vi.stubEnv('EMAIL_FROM', 'church@example.org');
    vi.stubEnv('RESEND_API_KEY', '');
    vi.stubEnv('USESEND_API_KEY', '');
    vi.stubEnv('USESEND_BASE_URL', '');
    vi.stubEnv('USESEND_ALLOW_INSECURE_HTTP', '');
    vi.stubEnv('SMTP_HOST', '');
    vi.stubEnv('SMTP_PORT', '');
    vi.stubEnv('SMTP_SECURE', '');
    vi.stubEnv('SMTP_USER', '');
    vi.stubEnv('SMTP_PASSWORD', '');
    vi.stubGlobal('fetch', vi.fn<typeof fetch>());
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it.each([
    { driver: '', key: '', mode: 'development' },
    { driver: 'disabled', key: 'test-key', mode: 'development' },
    { driver: 'resend', key: 'test-key', mode: 'test' },
  ] as const)('leaves delivery off without an active driver %#', async ({ driver, key, mode }) => {
    vi.stubEnv('NODE_ENV', mode);
    vi.stubEnv('EMAIL_DRIVER', driver);
    vi.stubEnv('RESEND_API_KEY', key);
    const { emailConfigured, sendEmail } = await import('./Email');

    expect(emailConfigured).toBeFalsy();
    await expect(sendEmail(message)).resolves.toBe('unconfigured');
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each(['disabled', 'resend'])('ignores inactive providers with %s selected', async (driver) => {
    vi.stubEnv('EMAIL_DRIVER', driver);
    vi.stubEnv('RESEND_API_KEY', 'test-key');
    vi.stubEnv('USESEND_BASE_URL', 'not-a-url');
    vi.stubEnv('USESEND_ALLOW_INSECURE_HTTP', 'invalid');
    vi.stubEnv('SMTP_PORT', 'tcp://relay:587');
    vi.stubEnv('SMTP_SECURE', 'invalid');
    const { emailConfigured } = await import('./Email');

    expect(emailConfigured).toBe(driver === 'resend');
  });

  it('keeps existing Resend deployments sending without a driver setting', async () => {
    vi.stubEnv('RESEND_API_KEY', 'legacy-key');
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ id: 'mail-1' }));
    const { emailConfigured, sendEmail } = await import('./Email');

    expect(emailConfigured).toBeTruthy();
    await expect(sendEmail(message)).resolves.toBe('sent');
    expect(fetch).toHaveBeenCalledExactlyOnceWith(
      'https://api.resend.com/emails',
      expect.anything(),
    );
  });

  it('routes only to the selected useSend instance when both keys are present', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('RESEND_API_KEY', 'other-key');
    vi.stubEnv('EMAIL_DRIVER', 'usesend');
    vi.stubEnv('USESEND_API_KEY', 'local-key');
    vi.stubEnv('USESEND_BASE_URL', 'https://mail.example.org/api');
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ emailId: 'mail-2' }));
    const { sendEmail } = await import('./Email');

    await expect(sendEmail(message)).resolves.toBe('sent');
    expect(fetch).toHaveBeenCalledExactlyOnceWith(
      'https://mail.example.org/api/v1/emails',
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'Bearer local-key' }),
      }),
    );
  });

  it.each([
    { mode: 'development', allowHttp: '' },
    { mode: 'production', allowHttp: 'true' },
  ] as const)('allows internal useSend HTTP in $mode with allowHttp=$allowHttp', async (config) => {
    vi.stubEnv('NODE_ENV', config.mode);
    vi.stubEnv('EMAIL_DRIVER', 'usesend');
    vi.stubEnv('USESEND_API_KEY', 'local-key');
    vi.stubEnv('USESEND_BASE_URL', 'http://usesend:3000/api');
    vi.stubEnv('USESEND_ALLOW_INSECURE_HTTP', config.allowHttp);
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ emailId: 'mail-3' }));
    const { sendEmail } = await import('./Email');

    await expect(sendEmail(message)).resolves.toBe('sent');
    expect(fetch).toHaveBeenCalledExactlyOnceWith(
      'http://usesend:3000/api/v1/emails',
      expect.anything(),
    );
  });

  it('configures a relay without credentials on port 587', async () => {
    vi.stubEnv('EMAIL_DRIVER', 'smtp');
    vi.stubEnv('SMTP_HOST', 'smtp.example.org');
    const { emailConfigured } = await import('./Email');
    const { Env } = await import('./Env');

    expect(emailConfigured).toBeTruthy();
    expect(Env.SMTP_PORT).toBe(587);
  });

  it.each([
    { EMAIL_DRIVER: 'resend' },
    { EMAIL_DRIVER: 'usesend' },
    { EMAIL_DRIVER: 'usesend', USESEND_API_KEY: 'test-key', USESEND_BASE_URL: 'ftp://example.org' },
    {
      EMAIL_DRIVER: 'usesend',
      USESEND_API_KEY: 'test-key',
      USESEND_BASE_URL: 'https://mail.example.org/api?',
    },
    {
      EMAIL_DRIVER: 'usesend',
      USESEND_API_KEY: 'test-key',
      USESEND_BASE_URL: 'https://mail.example.org/api#',
    },
    {
      NODE_ENV: 'production',
      EMAIL_DRIVER: 'usesend',
      USESEND_API_KEY: 'test-key',
      USESEND_BASE_URL: 'http://mail.example.org/api',
    },
    {
      NODE_ENV: 'production',
      EMAIL_DRIVER: 'usesend',
      USESEND_API_KEY: 'test-key',
      USESEND_BASE_URL: 'http://usesend:3000/api',
      USESEND_ALLOW_INSECURE_HTTP: 'false',
    },
    { EMAIL_DRIVER: 'usesend', USESEND_API_KEY: 'test-key', USESEND_ALLOW_INSECURE_HTTP: 'bad' },
    { EMAIL_DRIVER: 'smtp' },
    { EMAIL_DRIVER: 'smtp', SMTP_HOST: 'mail.example.org', SMTP_USER: 'sender' },
    { EMAIL_DRIVER: 'smtp', SMTP_HOST: 'mail.example.org', SMTP_PASSWORD: 'password' },
    { EMAIL_DRIVER: 'smtp', SMTP_HOST: 'mail.example.org', SMTP_PORT: '70000' },
    { EMAIL_DRIVER: 'smtp', SMTP_HOST: 'mail.example.org', SMTP_SECURE: 'invalid' },
    { EMAIL_DRIVER: 'smtp', SMTP_HOST: 'mail.example.org', EMAIL_FROM: '' },
  ])('refuses incomplete or invalid settings for $EMAIL_DRIVER %#', async (settings) => {
    for (const [key, value] of Object.entries<string | undefined>(settings)) {
      vi.stubEnv(key, value);
    }
    const error = vi.spyOn(console, 'error').mockReturnValue(undefined);
    try {
      await expect(import('./Email')).rejects.toThrow('Invalid environment variables');
    } finally {
      error.mockRestore();
    }
  });
});

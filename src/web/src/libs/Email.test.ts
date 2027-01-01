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
    vi.stubEnv('EMAIL_DRIVER', '');
    vi.stubEnv('EMAIL_FROM', 'church@example.org');
    vi.stubEnv('RESEND_API_KEY', '');
    vi.stubEnv('USESEND_API_KEY', '');
    vi.stubEnv('USESEND_BASE_URL', '');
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
    { EMAIL_DRIVER: 'smtp' },
    { EMAIL_DRIVER: 'smtp', SMTP_HOST: 'mail.example.org', SMTP_USER: 'sender' },
    { EMAIL_DRIVER: 'smtp', SMTP_HOST: 'mail.example.org', SMTP_PASSWORD: 'password' },
    { EMAIL_DRIVER: 'smtp', SMTP_HOST: 'mail.example.org', SMTP_PORT: '70000' },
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

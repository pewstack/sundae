import { describe, expect, it, vi } from 'vitest';
import { createResendSender, createUseSendSender } from './HttpEmail';

const message = {
  to: 'volunteer@example.org',
  subject: 'Organization invitation',
  text: 'Join North Church.',
  idempotencyKey: 'invite/1',
};
const settings = { apiKey: 'test-key', from: 'church@example.org' };
const conflict = (detail: string) =>
  Response.json({ error: { code: 'NOT_UNIQUE', message: detail } }, { status: 409 });
const accepted = () => Response.json({ id: 'mail-1' });
const skipWait = async () => {
  await Promise.resolve();
};

describe(createResendSender, () => {
  it.each([
    { to: 'name@example.com, person@example.net' },
    { subject: 'Service\r\nBcc: other@example.org' },
    { idempotencyKey: '' },
    { idempotencyKey: 'x'.repeat(257) },
  ])('rejects invalid recipients and headers before sending %#', async (fields) => {
    const request = vi.fn<typeof fetch>();
    const result = await createResendSender({ ...settings, request })({ ...message, ...fields });

    expect(result).toBe('failed');
    expect(request).not.toHaveBeenCalled();
  });

  it('reuses the payload and key after a timeout and rate limit', async () => {
    const request = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new Error('timeout'))
      .mockResolvedValueOnce(
        Response.json(
          { name: 'rate_limit_exceeded' },
          { status: 429, headers: { 'Retry-After': '2' } },
        ),
      )
      .mockResolvedValueOnce(accepted());
    const pause = vi.fn<(delay: number) => Promise<void>>(skipWait);

    await expect(createResendSender({ ...settings, request, pause })(message)).resolves.toBe(
      'sent',
    );
    expect(request).toHaveBeenCalledTimes(3);

    for (const [url, options] of request.mock.calls) {
      expect(url).toBe('https://api.resend.com/emails');
      expect(options).toMatchObject({
        method: 'POST',
        redirect: 'error',
        headers: { 'Idempotency-Key': message.idempotencyKey, Authorization: 'Bearer test-key' },
        body: JSON.stringify({
          from: settings.from,
          to: [message.to],
          subject: message.subject,
          text: message.text,
        }),
      });
    }

    expect(pause).toHaveBeenNthCalledWith(2, 2000);
  });

  it.each(['daily_quota_exceeded', 'monthly_quota_exceeded'])(
    'stops immediately on %s',
    async (name) => {
      const request = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(
          Response.json({ name }, { status: 429, headers: { 'Retry-After': '2' } }),
        );
      const pause = vi.fn<(delay: number) => Promise<void>>(skipWait);
      const send = createResendSender({ ...settings, request, pause });

      await expect(send(message)).resolves.toBe('failed');
      expect(request).toHaveBeenCalledOnce();
      expect(pause).not.toHaveBeenCalled();
    },
  );

  it('rechecks permission after each retry delay', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 429 }));
    const pause = vi.fn<(delay: number) => Promise<void>>(skipWait);
    const canRetry = async () => await Promise.resolve(pause.mock.calls.length === 1);

    await expect(
      createResendSender({ ...settings, request, pause })(message, canRetry),
    ).resolves.toBe('failed');
    expect(pause).toHaveBeenCalledTimes(2);
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('retries an in-flight duplicate but stops for a changed payload', async () => {
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        Response.json({ name: 'concurrent_idempotent_requests' }, { status: 409 }),
      )
      .mockResolvedValueOnce(
        Response.json({ name: 'invalid_idempotent_request' }, { status: 409 }),
      );
    const pause = vi.fn<(delay: number) => Promise<void>>(skipWait);

    await expect(createResendSender({ ...settings, request, pause })(message)).resolves.toBe(
      'failed',
    );
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('cancels the unused response body before waiting to retry', async () => {
    const cancel = vi.fn<() => void>();
    const response = new Response(new ReadableStream({ cancel }), { status: 503 });
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(response)
      .mockResolvedValueOnce(accepted());
    const pause = vi.fn<(delay: number) => Promise<void>>(skipWait);

    await expect(createResendSender({ ...settings, request, pause })(message)).resolves.toBe(
      'sent',
    );
    expect(cancel).toHaveBeenCalledBefore(pause);
  });

  it.each([401, 403, 422])('stops for a permanent error on status %i', async (status) => {
    const response = new Response('Rejected', { status });
    const request = vi.fn<typeof fetch>().mockResolvedValueOnce(response);

    await expect(createResendSender({ ...settings, request })(message)).resolves.toBe('failed');
    expect(response.bodyUsed).toBeTruthy();
    expect(request).toHaveBeenCalledOnce();
  });

  it('preserves a permanent rejection when cancellation fails', async () => {
    const cancel = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('Connection closed'));
    const response = new Response(new ReadableStream({ cancel }), { status: 401 });
    const request = vi.fn<typeof fetch>().mockResolvedValueOnce(response);
    const send = createResendSender({ ...settings, request, pause: skipWait });

    await expect(send(message)).resolves.toBe('failed');
    expect(cancel).toHaveBeenCalledOnce();
    expect(request).toHaveBeenCalledOnce();
  });

  it('returns a long provider deadline without waiting', async () => {
    const retryAt = new Date(Math.floor(Date.now() / 1000) * 1000 + 60_000);
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(null, { status: 503, headers: { 'Retry-After': retryAt.toUTCString() } }),
      );
    const pause = vi.fn<(delay: number) => Promise<void>>(skipWait);

    await expect(
      createResendSender({ ...settings, request, pause })(message),
    ).resolves.toStrictEqual({
      outcome: 'failed',
      retryAt,
    });
    expect(request).toHaveBeenCalledOnce();
    expect(pause).not.toHaveBeenCalled();
  });

  it('keeps a short provider delay on the final attempt', async () => {
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(null, { status: 429, headers: { 'Retry-After': '2' } }));
    const now = Date.now();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
    try {
      await expect(
        createResendSender({ ...settings, request, pause: skipWait })(message),
      ).resolves.toStrictEqual({
        outcome: 'failed',
        retryAt: new Date(now + 2000),
      });
      expect(request).toHaveBeenCalledTimes(3);
    } finally {
      clock.mockRestore();
    }
  });

  it('requires a receipt and limits repeated failures', async () => {
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(new Response('unexpected response'))
      .mockResolvedValueOnce(Response.json({}));
    const pause = vi.fn<(delay: number) => Promise<void>>(skipWait);

    await expect(createResendSender({ ...settings, request, pause })(message)).resolves.toBe(
      'failed',
    );
    expect(request).toHaveBeenCalledTimes(3);
    expect(pause).toHaveBeenCalledTimes(2);
  });
});

describe(createUseSendSender, () => {
  it.each([
    [undefined, 'https://app.usesend.com/api/v1/emails'],
    ['https://mail.example.org/api/', 'https://mail.example.org/api/v1/emails'],
  ])('submits a single email to %s', async (baseUrl, endpoint) => {
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ emailId: 'msg-1' }));
    const send = createUseSendSender({ ...settings, baseUrl, request });

    await expect(send(message)).resolves.toBe('sent');
    expect(request).toHaveBeenCalledExactlyOnceWith(
      endpoint,
      expect.objectContaining({
        method: 'POST',
        redirect: 'error',
        headers: expect.objectContaining({
          Authorization: 'Bearer test-key',
          'Idempotency-Key': message.idempotencyKey,
        }),
        body: JSON.stringify({
          from: settings.from,
          to: [message.to],
          subject: message.subject,
          text: message.text,
        }),
      }),
    );
  });

  it('retries a pending request and stops on a conflicting payload', async () => {
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        conflict('Request with same Idempotency-Key is in progress. Retry later.'),
      )
      .mockResolvedValueOnce(conflict('Idempotency-Key already used with a different payload'));
    const send = createUseSendSender({ ...settings, request, pause: skipWait });

    await expect(send(message)).resolves.toBe('failed');
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('requires a useSend receipt before reporting acceptance', async () => {
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(accepted())
      .mockResolvedValueOnce(Response.json({ emailId: 'msg-1' }));
    const send = createUseSendSender({ ...settings, request, pause: skipWait });

    await expect(send(message)).resolves.toBe('sent');
    expect(request).toHaveBeenCalledTimes(2);
  });
});

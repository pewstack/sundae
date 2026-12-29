import { describe, expect, it, vi } from 'vitest';
import { deliverEmail } from './EmailTransport';

const message = {
  to: 'volunteer@example.org',
  subject: 'Sunday rehearsal',
  text: 'Open My schedule to respond.',
  idempotencyKey: 'request/1',
};
const settings = { apiKey: 'test-key', from: 'church@example.org', message };
const accepted = () => Response.json({ id: 'mail-1' });
const skipWait = async () => {
  await Promise.resolve();
};

describe(deliverEmail, () => {
  it.each([{ apiKey: undefined }, { from: '' }])(
    'avoids delivery with a missing setting %#',
    async (config) => {
      const request = vi.fn<typeof fetch>();

      await expect(deliverEmail({ ...settings, ...config, request })).resolves.toBe('unconfigured');
      expect(request).not.toHaveBeenCalled();
    },
  );

  it.each([
    { to: 'name@example.com, person@example.net' },
    { subject: 'Service\r\nBcc: other@example.org' },
    { idempotencyKey: '' },
    { idempotencyKey: 'x'.repeat(257) },
  ])('rejects invalid recipients and headers before sending %#', async (fields) => {
    const request = vi.fn<typeof fetch>();
    const result = await deliverEmail({ ...settings, request, message: { ...message, ...fields } });

    expect(result).toBe('failed');
    expect(request).not.toHaveBeenCalled();
  });

  it('reuses the payload and key after a timeout and rate limit', async () => {
    const request = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new Error('timeout'))
      .mockResolvedValueOnce(new Response(null, { status: 429, headers: { 'Retry-After': '2' } }))
      .mockResolvedValueOnce(accepted());
    const pause = vi.fn<(delay: number) => Promise<void>>(skipWait);

    await expect(deliverEmail({ ...settings, request, pause })).resolves.toBe('sent');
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

  it('rechecks permission after each retry delay', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 429 }));
    const pause = vi.fn<(delay: number) => Promise<void>>(skipWait);
    const canRetry = async () => await Promise.resolve(pause.mock.calls.length === 1);

    await expect(deliverEmail({ ...settings, request, pause, canRetry })).resolves.toBe('failed');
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

    await expect(deliverEmail({ ...settings, request, pause })).resolves.toBe('failed');
    expect(request).toHaveBeenCalledTimes(2);
  });

  it.each([401, 403, 422])('stops for a permanent error on status %i', async (status) => {
    const request = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(null, { status }));

    await expect(deliverEmail({ ...settings, request })).resolves.toBe('failed');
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

    await expect(deliverEmail({ ...settings, request, pause })).resolves.toStrictEqual({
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
      await expect(deliverEmail({ ...settings, request, pause: skipWait })).resolves.toStrictEqual({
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

    await expect(deliverEmail({ ...settings, request, pause })).resolves.toBe('failed');
    expect(request).toHaveBeenCalledTimes(3);
    expect(pause).toHaveBeenCalledTimes(2);
  });
});

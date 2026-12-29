import { setTimeout as wait } from 'node:timers/promises';
import * as z from 'zod';

export type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  idempotencyKey: string;
};

const receipt = z.object({ id: z.string().min(1) });
const maxAttempts = 3;

type AttemptResult = 'sent' | 'failed' | { outcome: 'failed'; retryAt: Date };

function providerRetryAt(response: Response | undefined, now: number) {
  const retryAfter = response?.headers.get('Retry-After');
  if (!retryAfter) {
    return null;
  }
  const retryAt = /^\d+$/u.test(retryAfter)
    ? new Date(now + Number(retryAfter) * 1000)
    : new Date(retryAfter);
  return retryAt.getTime() > now ? retryAt : null;
}

async function outcome(response: Response) {
  const { status } = response;
  if (response.ok) {
    return receipt.safeParse(await response.json()).success ? 'sent' : 'retry';
  }
  if (status === 409) {
    const conflict = z.object({ name: z.literal('concurrent_idempotent_requests') });
    return conflict.safeParse(await response.json()).success ? 'retry' : 'failed';
  }
  return status === 408 || status === 429 || status >= 500 ? 'retry' : 'failed';
}

/**
 * Sends a single transactional message, keeping the same payload and key across retries.
 * @param options - Sender credentials, recipient, content and optional transport overrides.
 * @returns Provider acceptance or failure, including any outstanding provider delay.
 */
export async function deliverEmail(options: {
  apiKey?: string;
  from?: string;
  message: EmailMessage;
  canRetry?: () => Promise<boolean>;
  request?: typeof fetch;
  pause?: (milliseconds: number) => Promise<void>;
}): Promise<'unconfigured' | AttemptResult> {
  const { apiKey, from, message } = options;
  if (!apiKey || !from) {
    return 'unconfigured';
  }
  const { to, subject, text, idempotencyKey } = message;
  if (
    !z.email().safeParse(to).success ||
    !subject.trim() ||
    /[\r\n]/u.test(subject) ||
    !text.trim() ||
    !/^[!-~]{1,256}$/u.test(idempotencyKey)
  ) {
    return 'failed';
  }
  const body = JSON.stringify({ from, to: [to], subject, text });
  const headers = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
    'Idempotency-Key': idempotencyKey,
  };
  const request = options.request ?? fetch;
  const pause = options.pause ?? wait;

  async function attempt(index: number): Promise<AttemptResult> {
    let response: Response | undefined;
    let result: 'sent' | 'failed' | 'retry' = 'retry';
    try {
      response = await request('https://api.resend.com/emails', {
        method: 'POST',
        redirect: 'error',
        cache: 'no-store',
        headers,
        body,
        signal: AbortSignal.timeout(4000),
      });
      result = await outcome(response);
    } catch {
      // A timeout or incomplete response can occur after acceptance. Never log the payload.
    }
    if (result === 'sent') {
      return result;
    }
    const now = Date.now();
    const retryAt = providerRetryAt(response, now);
    const delay = retryAt ? retryAt.getTime() - now : 0;
    if (result === 'failed' || index + 1 === maxAttempts || delay > 3000) {
      return retryAt ? { outcome: 'failed', retryAt } : 'failed';
    }
    const minimum = 500 * 2 ** index + Math.floor(Math.random() * 200);
    await pause(Math.max(minimum, delay));
    if (options.canRetry && !(await options.canRetry())) {
      return 'failed';
    }
    return await attempt(index + 1);
  }

  return await attempt(0);
}

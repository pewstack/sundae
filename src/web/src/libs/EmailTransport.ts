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

function retryDelay(response: Response | undefined, attempt: number) {
  const minimum = 500 * 2 ** attempt + Math.floor(Math.random() * 200);
  const retryAfter = response?.headers.get('Retry-After');
  if (!retryAfter) {
    return minimum;
  }
  const delay = /^\d+$/u.test(retryAfter)
    ? Number(retryAfter) * 1000
    : Date.parse(retryAfter) - Date.now();
  return Number.isNaN(delay) ? minimum : Math.max(minimum, delay);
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
 * @param options Sender credentials, recipient, content and optional transport overrides.
 * @returns Provider acceptance or a reason to use the in-app fallback.
 */
export async function deliverEmail(options: {
  apiKey?: string;
  from?: string;
  message: EmailMessage;
  canRetry?: () => Promise<boolean>;
  request?: typeof fetch;
  pause?: (milliseconds: number) => Promise<void>;
}): Promise<'unconfigured' | 'sent' | 'failed'> {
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

  async function attempt(index: number): Promise<'sent' | 'failed'> {
    let response: Response | undefined;
    try {
      response = await request('https://api.resend.com/emails', {
        method: 'POST',
        redirect: 'error',
        cache: 'no-store',
        headers,
        body,
        signal: AbortSignal.timeout(4000),
      });
      const result = await outcome(response);
      if (result !== 'retry') {
        return result;
      }
    } catch {
      // A timeout or incomplete response can occur after acceptance. Never log the payload.
    }
    const delay = retryDelay(response, index);
    if (index + 1 === maxAttempts || delay > 3000) {
      return 'failed';
    }
    await pause(delay);
    if (options.canRetry && !(await options.canRetry())) {
      return 'failed';
    }
    return await attempt(index + 1);
  }

  return await attempt(0);
}

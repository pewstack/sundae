import { setTimeout as wait } from 'node:timers/promises';
import * as z from 'zod';
import { createEmailSender } from './EmailSender';
import type { EmailResult } from './EmailSender';

type Settings = {
  apiKey: string;
  from: string;
  request?: typeof fetch;
  pause?: (milliseconds: number) => Promise<void>;
};

type Provider = {
  endpoint: string;
  receipt: z.ZodType;
  inProgress: z.ZodType;
  quotaExceeded?: z.ZodType;
};

const maxAttempts = 3;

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

async function outcome(response: Response, provider: Provider) {
  const { status } = response;
  if (response.ok) {
    return provider.receipt.safeParse(await response.json()).success ? 'sent' : 'retry';
  }
  if (status === 409) {
    return provider.inProgress.safeParse(await response.json()).success ? 'retry' : 'failed';
  }
  if (status === 429 && provider.quotaExceeded) {
    return provider.quotaExceeded.safeParse(await response.json()).success ? 'failed' : 'retry';
  }
  // A cleanup error must not turn a permanent rejection into a retry.
  await response.body?.cancel().catch(() => null);
  return status === 408 || status === 429 || status >= 500 ? 'retry' : 'failed';
}

/**
 * Reuses the same payload and idempotency key across bounded retries.
 * @param settings - Sender credentials and optional transport overrides.
 * @param provider - API endpoint and response schemas.
 * @returns A sender for one provider.
 */
function createHttpSender(settings: Settings, provider: Provider) {
  const { apiKey, from, request = fetch, pause = wait } = settings;
  return createEmailSender(async (message, canRetry) => {
    const { to, subject, text, idempotencyKey } = message;
    const body = JSON.stringify({ from, to: [to], subject, text });
    const headers = {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKey,
    };

    async function attempt(index: number): Promise<EmailResult> {
      let response: Response | undefined;
      let result: 'sent' | 'failed' | 'retry' = 'retry';
      try {
        response = await request(provider.endpoint, {
          method: 'POST',
          redirect: 'error',
          cache: 'no-store',
          headers,
          body,
          signal: AbortSignal.timeout(4000),
        });
        result = await outcome(response, provider);
      } catch {
        // A timeout or incomplete response can occur after acceptance. Never log the payload.
      }
      if (result !== 'retry') {
        return result;
      }
      const now = Date.now();
      const retryAt = providerRetryAt(response, now);
      const delay = retryAt ? retryAt.getTime() - now : 0;
      if (index + 1 === maxAttempts || delay > 3000) {
        return retryAt ? { outcome: 'failed', retryAt } : 'failed';
      }
      const minimum = 500 * 2 ** index + Math.floor(Math.random() * 200);
      await pause(Math.max(minimum, delay));
      if (canRetry && !(await canRetry())) {
        return 'failed';
      }
      return await attempt(index + 1);
    }

    return await attempt(0);
  });
}

export function createResendSender(settings: Settings) {
  return createHttpSender(settings, {
    endpoint: 'https://api.resend.com/emails',
    receipt: z.object({ id: z.string().min(1) }),
    inProgress: z.object({ name: z.literal('concurrent_idempotent_requests') }),
    quotaExceeded: z.object({ name: z.enum(['daily_quota_exceeded', 'monthly_quota_exceeded']) }),
  });
}

export function createUseSendSender(settings: Settings & { baseUrl?: string }) {
  const baseUrl = settings.baseUrl ?? 'https://app.usesend.com/api';
  return createHttpSender(settings, {
    endpoint: `${baseUrl.replace(/\/$/u, '')}/v1/emails`,
    receipt: z.object({ emailId: z.string().min(1) }),
    // useSend returns NOT_UNIQUE for both an active request and a changed payload.
    inProgress: z.object({
      error: z.object({
        code: z.literal('NOT_UNIQUE'),
        message: z.string().includes('in progress'),
      }),
    }),
  });
}

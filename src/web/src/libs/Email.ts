import type { EmailMessage } from './EmailTransport';
import { deliverEmail } from './EmailTransport';
import { Env } from './Env';

const apiKey = Env.NODE_ENV === 'test' ? undefined : Env.RESEND_API_KEY;
export const emailConfigured = Boolean(apiKey && Env.EMAIL_FROM);

/**
 * Sends transactional email through the deployment’s configured account.
 * @param message - One recipient and the message to send.
 * @param canRetry - Rechecks authorization after each retry delay.
 * @returns Provider acceptance, missing configuration or failed dispatch.
 */
export async function sendEmail(message: EmailMessage, canRetry?: () => Promise<boolean>) {
  return await deliverEmail({
    apiKey,
    from: Env.EMAIL_FROM,
    message,
    canRetry,
  });
}

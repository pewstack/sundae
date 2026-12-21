import type { EmailMessage } from './EmailTransport';
import { deliverEmail } from './EmailTransport';
import { Env } from './Env';

/**
 * Sends transactional email through the deployment’s configured account.
 * @param message One recipient and the message to send.
 * @returns Provider acceptance, missing configuration or failed dispatch.
 */
export async function sendEmail(message: EmailMessage) {
  return await deliverEmail({
    apiKey: Env.NODE_ENV === 'test' ? undefined : Env.RESEND_API_KEY,
    from: Env.EMAIL_FROM,
    message,
  });
}

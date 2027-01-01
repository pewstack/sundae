import type { EmailMessage } from '@sundae/libs/email';
import { createResendSender, createSmtpSender, createUseSendSender } from '@sundae/libs/email';
import { Env } from './Env';

function configureEmail() {
  if (Env.NODE_ENV === 'test' || Env.EMAIL_DRIVER === 'disabled') {
    return null;
  }
  const from = Env.EMAIL_FROM;
  if (Env.EMAIL_DRIVER === 'resend') {
    return createResendSender({ from, apiKey: Env.RESEND_API_KEY });
  }
  if (Env.EMAIL_DRIVER === 'usesend') {
    return createUseSendSender({
      from,
      apiKey: Env.USESEND_API_KEY,
      baseUrl: Env.USESEND_BASE_URL,
    });
  }
  return createSmtpSender({
    from,
    host: Env.SMTP_HOST,
    port: Env.SMTP_PORT,
    secure: Env.SMTP_SECURE,
    auth: Env.SMTP_USER ? { user: Env.SMTP_USER, pass: Env.SMTP_PASSWORD } : undefined,
  });
}

const sender = configureEmail();
export const emailConfigured = Boolean(sender);

/**
 * Sends transactional email through the deployment’s configured account.
 * @param message - One recipient and the message to send.
 * @param canRetry - Rechecks authorization after each retry delay.
 * @returns Provider acceptance, missing configuration or failed dispatch.
 */
export async function sendEmail(message: EmailMessage, canRetry?: () => Promise<boolean>) {
  return sender ? await sender(message, canRetry) : 'unconfigured';
}

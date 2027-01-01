import * as z from 'zod';

export type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  idempotencyKey: string;
};

export type EmailResult = 'sent' | 'failed' | { outcome: 'failed'; retryAt: Date };

export type EmailSender = (
  message: EmailMessage,
  canRetry?: () => Promise<boolean>,
) => Promise<EmailResult>;

/**
 * Restricts each delivery to one recipient and a single subject line.
 * @param send - Provider submission function.
 * @returns A sender that rejects invalid messages before submission.
 */
export function createEmailSender(send: EmailSender): EmailSender {
  return async (message, canRetry) => {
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
    return await send(message, canRetry);
  };
}

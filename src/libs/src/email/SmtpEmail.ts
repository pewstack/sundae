import { createTransport } from 'nodemailer';
import { createEmailSender } from './EmailSender';

/**
 * Submits once over TLS. A timeout after DATA can mean the relay accepted the email.
 * @param options - Sender address and relay connection settings.
 * @returns A sender for one SMTP relay.
 */
export function createSmtpSender(options: {
  from: string;
  host: string;
  port: number;
  secure?: boolean;
  auth?: { user: string; pass: string };
}) {
  const secure = options.secure ?? options.port === 465;
  const transport = createTransport({
    host: options.host,
    port: options.port,
    auth: options.auth,
    secure,
    requireTLS: !secure,
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 10_000,
    dnsTimeout: 5000,
    disableFileAccess: true,
    disableUrlAccess: true,
  });

  return createEmailSender(async ({ to, subject, text }) => {
    try {
      const result = await transport.sendMail({ from: options.from, to, subject, text });
      return result.accepted.length === 1 ? 'sent' : 'failed';
    } catch {
      // SMTP errors can include the recipient or part of the message.
      return 'failed';
    }
  });
}

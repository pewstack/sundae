// Server-only delivery drivers. The client supplies credentials and the sender address.
export type { EmailMessage } from './EmailSender';
export { createResendSender, createUseSendSender } from './HttpEmail';
export { createSmtpSender } from './SmtpEmail';

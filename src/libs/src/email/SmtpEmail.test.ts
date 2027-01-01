import { createTransport } from 'nodemailer';
import Mail from 'nodemailer/lib/mailer';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createSmtpSender } from './SmtpEmail';

vi.mock(import('nodemailer'), { spy: true });
const sendMail = vi.fn<() => Promise<{ accepted: string[] }>>();
vi.spyOn(Mail.prototype, 'sendMail').mockImplementation(sendMail);

const settings = { from: 'church@example.org', host: 'smtp.example.org', port: 587 };
const message = {
  to: 'volunteer@example.org',
  subject: 'Organization invitation',
  text: 'Join North Church.',
  idempotencyKey: 'invite/1',
};

describe(createSmtpSender, () => {
  beforeEach(() => {
    sendMail.mockReset();
  });

  it.each([
    { port: 465, secure: undefined, implicit: true },
    { port: 587, secure: undefined, implicit: false },
    { port: 2465, secure: true, implicit: true },
  ])('requires encrypted delivery on port $port', async ({ port, secure, implicit }) => {
    const auth = { user: 'user', pass: 'password' };
    const send = createSmtpSender({ ...settings, auth, port, secure });
    sendMail.mockResolvedValueOnce({ accepted: [message.to] });

    await expect(send(message)).resolves.toBe('sent');
    expect(createTransport).toHaveBeenLastCalledWith(
      expect.objectContaining({
        host: settings.host,
        port,
        auth,
        secure: implicit,
        requireTLS: !implicit,
      }),
    );
    expect(sendMail).toHaveBeenCalledExactlyOnceWith({
      from: settings.from,
      to: message.to,
      subject: message.subject,
      text: message.text,
    });
  });

  it('stops after an ambiguous relay timeout', async () => {
    const send = createSmtpSender(settings);
    sendMail.mockRejectedValueOnce(new Error('SMTP timeout'));

    await expect(send(message)).resolves.toBe('failed');
    expect(sendMail).toHaveBeenCalledOnce();
  });

  it('reports failure when the relay accepts no recipient', async () => {
    const send = createSmtpSender(settings);
    sendMail.mockResolvedValueOnce({ accepted: [] });

    await expect(send(message)).resolves.toBe('failed');
  });

  it('rejects multiple recipients before submitting to the relay', async () => {
    const send = createSmtpSender(settings);

    await expect(send({ ...message, to: 'one@example.org, two@example.org' })).resolves.toBe(
      'failed',
    );
    expect(sendMail).not.toHaveBeenCalled();
  });
});

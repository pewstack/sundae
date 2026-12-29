import { APIError } from 'better-auth/api';
import { hasLocale } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import { sendEmail } from './Email';
import { routing } from './I18nRouting';

/**
 * Sends an account verification link without disclosing the requesting workspace.
 * @param data - Account and verification URL from Better Auth.
 * @param request - Verification request carrying the interface language.
 * @throws {APIError} If the email provider does not accept the message.
 */
export async function sendVerificationEmail(
  data: { user: { email: string }; url: string },
  request?: Request,
) {
  const language = request?.headers.get('accept-language');
  const locale = hasLocale(routing.locales, language) ? language : routing.defaultLocale;
  const t = await getTranslations({ locale, namespace: 'VerificationEmail' });
  const link = new URL(data.url);
  // The caller can supply a private callback URL, even outside the Planner UI.
  link.searchParams.set('callbackURL', '/');
  const result = await sendEmail({
    to: data.user.email,
    idempotencyKey: `verification/${crypto.randomUUID()}`,
    subject: t('subject'),
    text: t('body', { link: link.href }),
  });
  if (result !== 'sent') {
    throw new APIError('BAD_GATEWAY', { code: 'VERIFICATION_EMAIL_FAILED' });
  }
}

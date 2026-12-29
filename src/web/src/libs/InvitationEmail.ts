import { AsyncLocalStorage } from 'node:async_hooks';
import { sundaeConfig } from '@sundae/config';
import type { Locale } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import { getBaseUrl, getI18nPath } from '@/utils/Helpers';
import { sendEmail } from './Email';
import { logger } from './Logger';

type InvitationDelivery = {
  locale: Locale;
  status?: Extract<Awaited<ReturnType<typeof sendEmail>>, string>;
};

// Better Auth awaits its email hook but returns only the invitation. Keep the
// delivery result with the action that created it, even for simultaneous invites.
export const invitationDelivery = new AsyncLocalStorage<InvitationDelivery>();

export function invitationLink(id: string, locale: string) {
  const path = getI18nPath(`/accept-invitation/${encodeURIComponent(id)}`, locale);
  return new URL(path, getBaseUrl()).href;
}

/**
 * Delivers an invitation after Better Auth saves it, including calls through its HTTP API.
 * @param data - Newly created or renewed invitation.
 */
export async function sendInvitationEmail(data: {
  id: string;
  email: string;
  organization: { name: string };
  invitation: { expiresAt: Date };
}) {
  const delivery = invitationDelivery.getStore();
  const locale = delivery?.locale ?? sundaeConfig.i18n.defaultLocale;
  const t = await getTranslations({ locale, namespace: 'InvitationEmail' });
  const result = await sendEmail({
    to: data.email,
    idempotencyKey: `invite/${data.id}/${data.invitation.expiresAt.getTime()}`,
    subject: t('subject', { name: sundaeConfig.name }),
    text: t('body', {
      name: sundaeConfig.name,
      organization: data.organization.name.replaceAll(/[\r\n]+/gu, ' '),
      link: invitationLink(data.id, locale),
    }),
  });
  const status = typeof result === 'string' ? result : result.outcome;
  if (delivery) {
    delivery.status = status;
  }
  if (status === 'failed') {
    logger.error('Organization invitation email failed');
  }
}

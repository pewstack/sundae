import { createTranslator } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import { describe, expect, it, vi } from 'vitest';
import { loadMessages } from '@/locales';
import { getBaseUrl } from '@/utils/Helpers';
import { sendEmail } from './Email';
import { invitationDelivery, sendInvitationEmail } from './InvitationEmail';

vi.mock(import('./Email'), () => ({ sendEmail: vi.fn<typeof sendEmail>() }));
vi.mock(import('next-intl/server'));

describe('Invitation email', () => {
  it.each(['sent', 'failed'] as const)(
    'reports %s and uses the localized acceptance link',
    async (status) => {
      vi.mocked(sendEmail).mockResolvedValueOnce(status);
      vi.mocked(getTranslations<'InvitationEmail'>).mockImplementationOnce(async (options) => {
        const locale = options?.locale ?? 'en';
        return createTranslator({
          locale,
          namespace: 'InvitationEmail',
          messages: await loadMessages(locale),
        });
      });
      const expiresAt = new Date('2030-10-19T13:00:00Z');
      const delivery = await invitationDelivery.run({ locale: 'fr' }, async () => {
        await sendInvitationEmail({
          id: 'guest/1',
          email: 'guest@example.org',
          organization: { name: 'North\nChurch' },
          invitation: { expiresAt },
        });
        return invitationDelivery.getStore()?.status;
      });

      expect(delivery).toBe(status);

      const message = vi.mocked(sendEmail).mock.lastCall?.[0];

      expect(message?.to).toBe('guest@example.org');
      expect(message?.subject).toContain('Rejoignez une organisation');
      expect(message?.text).toContain('North Church');
      expect(message?.text.split('\n')).toContain(
        new URL('/fr/accept-invitation/guest%2F1', getBaseUrl()).href,
      );
    },
  );
});

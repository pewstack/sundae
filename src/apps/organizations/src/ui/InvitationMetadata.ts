import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

/**
 * Builds the page metadata for the invitation page.
 * @param options Metadata settings.
 * @param options.locale The locale the page renders in.
 * @returns Metadata for the host route to return from `generateMetadata`.
 */
export const createAcceptInvitationMetadata = async (options: {
  locale: string;
}): Promise<Metadata> => {
  const t = await getTranslations({ locale: options.locale, namespace: 'AcceptInvitation' });

  return { title: t('meta_title') };
};

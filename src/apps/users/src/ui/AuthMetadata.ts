import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

/**
 * Builds the page metadata for the sign-in page.
 * @param options Metadata settings.
 * @param options.locale The locale the page renders in.
 * @returns Metadata for the host route to return from `generateMetadata`.
 */
export const createSignInMetadata = async (options: { locale: string }): Promise<Metadata> => {
  const t = await getTranslations({ locale: options.locale, namespace: 'SignIn' });

  return {
    title: t('meta_title'),
    description: t('meta_description'),
  };
};

/**
 * Builds the page metadata for the sign-up page.
 * @param options Metadata settings.
 * @param options.locale The locale the page renders in.
 * @returns Metadata for the host route to return from `generateMetadata`.
 */
export const createSignUpMetadata = async (options: { locale: string }): Promise<Metadata> => {
  const t = await getTranslations({ locale: options.locale, namespace: 'SignUp' });

  return {
    title: t('meta_title'),
    description: t('meta_description'),
  };
};

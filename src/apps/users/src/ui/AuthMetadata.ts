import type { AppTranslator, PageMetadata } from '@sundae/libs/registry';

/**
 * Builds the page metadata for the sign-in page.
 * @param options - Metadata settings.
 * @param options.t - Resolver for the `SignIn` namespace, supplied by the client.
 * @returns Metadata for the host route to present.
 */
export const createSignInMetadata = (options: {
  t: AppTranslator<'meta_title' | 'meta_description'>;
}): PageMetadata => ({
  title: options.t('meta_title'),
  description: options.t('meta_description'),
});

/**
 * Builds the page metadata for the sign-up page.
 * @param options - Metadata settings.
 * @param options.t - Resolver for the `SignUp` namespace, supplied by the client.
 * @returns Metadata for the host route to present.
 */
export const createSignUpMetadata = (options: {
  t: AppTranslator<'meta_title' | 'meta_description'>;
}): PageMetadata => ({
  title: options.t('meta_title'),
  description: options.t('meta_description'),
});

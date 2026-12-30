import type { AppTranslator, PageMetadata } from '@sundae/libs/registry';

/**
 * Builds the page metadata for the consent screen.
 * @param options - Metadata settings.
 * @param options.t - Resolver for the `McpConsent` namespace, supplied by the client.
 * @returns Metadata for the host route to present.
 */
export const createConsentMetadata = (options: {
  t: AppTranslator<'meta_title' | 'meta_description'>;
}): PageMetadata => ({
  title: options.t('meta_title'),
  description: options.t('meta_description'),
});

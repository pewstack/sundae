import type { AppTranslator, PageMetadata } from '@sundae/libs/registry';

/**
 * Builds the page metadata for the counter app.
 * @param options - Metadata settings.
 * @param options.t - Resolver for the `Counter` namespace, supplied by the client.
 * @returns Metadata for the host route to present.
 */
export const createCounterMetadata = (options: {
  t: AppTranslator<'name' | 'description'>;
}): PageMetadata => ({
  title: options.t('name'),
  description: options.t('description'),
});

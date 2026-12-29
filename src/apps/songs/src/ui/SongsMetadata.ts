import type { AppTranslator, PageMetadata } from '@sundae/libs/registry';

/**
 * Builds the page metadata for the songs workspace.
 * @param options - Metadata settings.
 * @param options.t - Resolver for the `Songs` namespace, supplied by the client.
 * @returns Metadata for the host route to present.
 */
export const createSongsMetadata = (options: {
  t: AppTranslator<'name' | 'description'>;
}): PageMetadata => ({
  title: options.t('name'),
  description: options.t('description'),
});

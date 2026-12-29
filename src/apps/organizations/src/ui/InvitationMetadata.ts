import type { AppTranslator, PageMetadata } from '@sundae/libs/registry';

/**
 * Builds the page metadata for the invitation page.
 * @param options - Metadata settings.
 * @param options.t - Resolver for the `AcceptInvitation` namespace, supplied by the client.
 * @returns Metadata for the host route to present.
 */
export const createAcceptInvitationMetadata = (options: {
  t: AppTranslator<'meta_title'>;
}): PageMetadata => ({
  title: options.t('meta_title'),
});

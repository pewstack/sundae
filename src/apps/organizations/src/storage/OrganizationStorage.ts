import { buildObjectKey } from '@sundae/libs/storage/keys';

/**
 * Names an organization in a storage key. Every object an organization owns
 * sits under `org/<id>/`, so a bucket policy can grant a tenant that prefix
 * and nothing beside it.
 */
export const organizationOwnerType = 'org';

/**
 * Builds the key an organization's logo is stored under.
 *
 * The file name carries a digest of the image, so a new logo never lands on
 * the key the old one used and a browser can cache either one forever.
 * @param options - Key settings.
 * @param options.organizationId - Organization the logo belongs to.
 * @param options.name - File name, digest and extension.
 * @returns The storage key.
 * @throws {Error} When the identifier or the name is unsafe to use in a key.
 */
export const organizationLogoKey = (options: { organizationId: string; name: string }) =>
  buildObjectKey({
    owners: [{ type: organizationOwnerType, id: options.organizationId }],
    resource: 'logo',
    name: options.name,
  });

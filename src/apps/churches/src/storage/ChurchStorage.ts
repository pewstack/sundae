import { organizationOwnerType } from '@sundae/app-organizations/storage';
import { buildObjectKey } from '@sundae/libs/storage/keys';

/**
 * Names a church in a storage key. A church sits inside the organization that
 * runs it, so its objects live under `org/<id>/church/<id>/` and a policy
 * written for the organization already covers them.
 */
export const churchOwnerType = 'church';

/**
 * Builds the key a church's logo is stored under.
 *
 * The file name carries a digest of the image, so a new logo never lands on
 * the key the old one used and a browser can cache either one forever.
 * @param options - Key settings.
 * @param options.organizationId - Organization the church belongs to.
 * @param options.churchId - Church the logo belongs to.
 * @param options.name - File name, digest and extension.
 * @returns The storage key.
 * @throws {Error} When an identifier or the name is unsafe to use in a key.
 */
export const churchLogoKey = (options: {
  organizationId: string;
  churchId: string;
  name: string;
}) =>
  buildObjectKey({
    owners: [
      { type: organizationOwnerType, id: options.organizationId },
      { type: churchOwnerType, id: options.churchId },
    ],
    resource: 'logo',
    name: options.name,
  });

import { churchLogoKey } from '@sundae/app-churches/storage';
import { parseObjectKey } from '@sundae/libs/storage/keys';
import { readImageDataUrl } from '@/libs/ImageUpload';
import { logger } from '@/libs/Logger';
import { storage } from '@/libs/Storage';

/** The browser resizes a logo to 192px before sending it; this only guards the server. */
const maxLogoBytes = 1024 * 1024;

/** A key names its own contents, so the object never changes and may be held forever. */
const logoCacheControl = 'private, max-age=31536000, immutable';

/**
 * Puts a newly chosen logo in storage, under the church that owns it.
 *
 * The key is derived here rather than sent by the browser, so a church can
 * only ever write within its own prefix.
 * @param options Upload settings.
 * @param options.organizationId Organization the church belongs to.
 * @param options.churchId Church the logo belongs to.
 * @param options.value What the form holds: a data URL for a new image, an existing key, or `null`.
 * @returns The key to save, or `null` when the church has no logo.
 * @throws {Error} When the value is neither a key, a usable image, nor empty.
 */
export const storeChurchLogo = async (options: {
  organizationId: string;
  churchId: string;
  value: string | null;
}) => {
  if (!options.value) {
    return null;
  }

  // An unchanged logo arrives as the key it already has.
  const existing = parseObjectKey(options.value);
  if (existing) {
    const [org, church] = existing.owners;
    if (org?.id !== options.organizationId || church?.id !== options.churchId) {
      throw new Error('Logo belongs to another church');
    }
    return options.value;
  }

  const image = readImageDataUrl(options.value, { maxBytes: maxLogoBytes });
  if (!image) {
    throw new Error('Unsupported logo');
  }

  const key = churchLogoKey({
    organizationId: options.organizationId,
    churchId: options.churchId,
    name: image.name,
  });
  await storage.put({
    key,
    body: image.bytes,
    contentType: image.contentType,
    cacheControl: logoCacheControl,
  });

  return key;
};

/**
 * Drops a logo nothing points at any more.
 *
 * A leftover object costs a little space and nothing else, so a failure here
 * is logged rather than allowed to fail the save that caused it.
 * @param key Key to delete, or `null` when there was nothing stored.
 */
export const discardChurchLogo = async (key: string | null) => {
  if (!key || !parseObjectKey(key)) {
    return;
  }

  await storage.remove(key).catch((error: unknown) => {
    logger.warn('Could not delete a replaced church logo: {error}', { error });
  });
};

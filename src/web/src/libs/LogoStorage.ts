import { parseObjectKey } from '@sundae/libs/storage/keys';
import { readImageDataUrl } from '@/libs/ImageUpload';
import { logger } from '@/libs/Logger';
import { immutableCacheControl, storage } from '@/libs/Storage';

/** The browser resizes a logo to 192px before sending it; this only guards the server. */
const maxLogoBytes = 1024 * 1024;

/** What a save settled on: the key to record, or why the picture was refused. */
export type StoredLogo =
  | { key: string | null; error?: never }
  | { key?: never; error: 'LOGO_UNSUPPORTED' };

/**
 * Puts a newly chosen logo in storage, under whatever owns it.
 *
 * The key is built here rather than taken from the browser, so an upload can
 * only ever land inside its owner's prefix. A logo that has not changed
 * arrives as the key it already has: rebuilding that key from its file name
 * and comparing proves the whole of it — owner chain, resource and name —
 * belongs to what is being saved, so one tenant cannot claim another's object
 * by pasting its key into the form.
 * @param options - Upload settings.
 * @param options.buildKey - Builds the key for a file name, as the owning app defines it.
 * @param options.value - What the form holds: a data URL for a new image, an existing key, or `null`.
 * @returns The key to save, or the code for a picture that cannot be stored.
 * @throws {Error} When the value is a key that belongs somewhere else.
 */
export const storeLogo = async (options: {
  buildKey: (name: string) => string;
  value: string | null;
}): Promise<StoredLogo> => {
  if (!options.value) {
    return { key: null };
  }

  const existing = parseObjectKey(options.value);
  if (existing) {
    if (options.buildKey(existing.name) !== options.value) {
      throw new Error('Logo belongs to another owner');
    }
    return { key: options.value };
  }

  const image = readImageDataUrl(options.value, { maxBytes: maxLogoBytes });
  if (!image) {
    return { error: 'LOGO_UNSUPPORTED' };
  }

  const key = options.buildKey(image.name);
  await storage.put({
    key,
    body: image.bytes,
    contentType: image.contentType,
    cacheControl: immutableCacheControl,
  });

  return { key };
};

/**
 * Drops a logo nothing points at any more.
 *
 * A leftover object costs a little space and nothing else, so a failure here
 * is logged rather than allowed to fail the save that caused it.
 * @param key - Key to delete, or `null` when there was nothing stored.
 */
export const discardLogo = async (key: string | null) => {
  if (!key || !parseObjectKey(key)) {
    return;
  }

  await storage.remove(key).catch((error: unknown) => {
    logger.warn('Could not delete a replaced logo: {error}', { error });
  });
};

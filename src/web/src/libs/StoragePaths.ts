import { parseObjectKey } from '@sundae/libs/storage/keys';

/**
 * Where the application serves stored objects from.
 *
 * Objects are read through the application rather than straight from the
 * bucket: the backing service is reachable only on the deployment's own
 * network, and every read is checked against what the key says owns it.
 *
 * Kept in step with the route at `src/web/src/app/api/storage/[...key]`.
 */
const storageBasePath = '/api/storage';

export const storagePath = (key: string) => `${storageBasePath}/${key}`;

/**
 * Resolves what an image field holds into something an `<img>` can load.
 *
 * A storage key becomes a path into this application. Anything else is handed
 * back untouched, which keeps the logos saved as data URLs before objects
 * moved into storage rendering until their next save.
 * @param value - Stored value, a key or a URL.
 * @returns A usable image source, or `null` when there is no image.
 */
export const imageSource = (value: string | null | undefined) => {
  if (!value) {
    return null;
  }

  return parseObjectKey(value) ? storagePath(value) : value;
};

/**
 * Turns an image source back into the value to store for it, undoing
 * `imageSource` so an untouched image saves as the key it already has.
 * @param source - What the form holds: a path into this application, a newly chosen image, or nothing.
 * @returns The key behind a served path, or the source itself when it names none.
 */
export const toStorageKey = (source: string | null | undefined) => {
  if (!source) {
    return null;
  }

  const prefix = `${storageBasePath}/`;
  const key = source.startsWith(prefix) ? source.slice(prefix.length) : source;

  return parseObjectKey(key) ? key : source;
};

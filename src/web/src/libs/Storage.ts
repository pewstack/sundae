import type { ObjectStorage } from '@sundae/libs/storage';
import { createFileStorage, createS3Storage } from '@sundae/libs/storage';
import { Env } from './Env';

declare global {
  var cachedStorage: ObjectStorage | undefined;
}

/**
 * A key names a digest of its own contents, so what it holds can never change
 * under a reader and the object may be cached for as long as it is kept.
 * Written with the object and sent again when the route serves it.
 */
export const immutableCacheControl = 'private, max-age=31536000, immutable';

// A deployment picks its backend here and nothing downstream notices which one
// it got: an app and a route both see the same `ObjectStorage`.
const createStorage = () =>
  Env.STORAGE_DRIVER === 'file'
    ? createFileStorage({ directory: Env.FILE_STORAGE_DIRECTORY })
    : createS3Storage({
        endpoint: Env.S3_STORAGE_ENDPOINT,
        region: Env.S3_STORAGE_REGION,
        bucket: Env.S3_STORAGE_BUCKET,
        accessKeyId: Env.S3_STORAGE_ACCESS_KEY_ID,
        secretAccessKey: Env.S3_STORAGE_SECRET_ACCESS_KEY,
        forcePathStyle: Env.S3_STORAGE_FORCE_PATH_STYLE,
      });

const storage = globalThis.cachedStorage ?? createStorage();

// Share the client, and the sockets it keeps open, across hot reloads.
if (Env.NODE_ENV !== 'production') {
  globalThis.cachedStorage = storage;
}

export { storage };
